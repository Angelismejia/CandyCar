/**
 * Cuentas de jugador.
 *
 * Decisiones de seguridad, que aquí no son opcionales:
 *
 * - **Las contraseñas no se guardan.** Se guarda un hash con `scrypt`, que
 *   está pensado precisamente para esto: es lento y consume memoria a
 *   propósito, así que probar millones de contraseñas sale caro. Cada cuenta
 *   lleva su propia sal aleatoria, de modo que dos personas con la misma
 *   contraseña tienen hashes distintos y una tabla precalculada no sirve.
 * - **La comparación es de tiempo constante** (`timingSafeEqual`). Comparar
 *   con `===` tarda más cuanto más coincide el principio, y eso, medido con
 *   paciencia, filtra información.
 * - **Se limitan los intentos fallidos** por usuario.
 * - El hash y la sal **nunca salen** de este archivo: lo que se devuelve
 *   siempre es el perfil público.
 *
 * El almacenamiento es un archivo JSON. Para un juego que se ejecuta en el PC
 * de casa es lo correcto: no hace falta instalar ni pagar nada, y el archivo
 * se puede abrir y leer. Si algún día hiciera falta una base de datos, solo
 * habría que cambiar esta clase.
 */

import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import {
  LIMITES,
  validarClave,
  validarUsuario,
  type EstadisticasPerfil,
  type PerfilPublico,
  type Presencia,
  type Sesion,
} from '@candy-car/shared';

const scryptAsync = promisify(scrypt) as (
  clave: string | Buffer,
  sal: string | Buffer,
  largo: number,
) => Promise<Buffer>;

const LARGO_HASH = 64;

/** Una cuenta tal y como se guarda en disco. Nunca se envía entera. */
interface CuentaGuardada {
  id: string;
  usuario: string;
  usuarioNormalizado: string;
  nombre: string;
  avatar: string | null;
  personaje: string;
  bio: string;
  creado: number;
  /** Hash de la contraseña en hexadecimal. */
  hash: string;
  /** Sal en hexadecimal. */
  sal: string;
  stats: EstadisticasPerfil;
  /** Ids de perfiles a los que sigue. */
  siguiendo: string[];
  /** Ids de amigos confirmados. */
  amigos: string[];
  /** Solicitudes de amistad recibidas, por id. */
  solicitudes: string[];
}

interface Conversacion {
  /** Clave: los dos ids ordenados y unidos por «|». */
  clave: string;
  mensajes: { id: string; autor: string; texto: string; enviado: number }[];
  /** Último mensaje leído por cada participante. */
  leidoHasta: Record<string, number>;
}

interface Disco {
  version: number;
  cuentas: CuentaGuardada[];
  conversaciones: Conversacion[];
}

const VERSION_DISCO = 1;

export class AlmacenCuentas {
  private cuentas = new Map<string, CuentaGuardada>();
  /** usuarioNormalizado -> id. */
  private porUsuario = new Map<string, string>();
  private conversaciones = new Map<string, Conversacion>();
  /** token -> { id, expira }. */
  private sesiones = new Map<string, { id: string; expira: number }>();
  /** usuarioNormalizado -> intentos fallidos y cuándo empezaron. */
  private intentos = new Map<string, { fallos: number; desde: number }>();
  /** id -> presencia actual. */
  private presencias = new Map<string, Presencia>();

  private guardadoPendiente: NodeJS.Timeout | null = null;

  constructor(private readonly archivo: string) {
    this.cargar();
  }

  // -----------------------------------------------------------------------
  // Persistencia
  // -----------------------------------------------------------------------

  private cargar(): void {
    try {
      if (!fs.existsSync(this.archivo)) return;
      const datos = JSON.parse(fs.readFileSync(this.archivo, 'utf8')) as Disco;
      if (datos.version !== VERSION_DISCO) {
        console.warn('[cuentas] versión de archivo distinta: se empieza de cero');
        return;
      }
      for (const c of datos.cuentas ?? []) {
        this.cuentas.set(c.id, c);
        this.porUsuario.set(c.usuarioNormalizado, c.id);
      }
      for (const conv of datos.conversaciones ?? []) {
        this.conversaciones.set(conv.clave, conv);
      }
      console.log(`[cuentas] ${this.cuentas.size} cuentas cargadas`);
    } catch (e) {
      console.error('[cuentas] no se pudo leer el archivo:', (e as Error).message);
    }
  }

  /**
   * Guarda en disco, agrupando escrituras.
   *
   * Sin esto, cada mensaje de chat reescribiría el archivo entero. Con un
   * retraso de un segundo, una ráfaga de veinte mensajes se guarda una vez.
   */
  private guardar(): void {
    if (this.guardadoPendiente) return;
    this.guardadoPendiente = setTimeout(() => {
      this.guardadoPendiente = null;
      try {
        const datos: Disco = {
          version: VERSION_DISCO,
          cuentas: [...this.cuentas.values()],
          conversaciones: [...this.conversaciones.values()],
        };
        fs.mkdirSync(path.dirname(this.archivo), { recursive: true });
        // Escritura atómica: primero a un temporal y luego se renombra. Si se
        // corta la luz a mitad, el archivo bueno sigue intacto.
        const temporal = `${this.archivo}.tmp`;
        fs.writeFileSync(temporal, JSON.stringify(datos, null, 2));
        fs.renameSync(temporal, this.archivo);
      } catch (e) {
        console.error('[cuentas] no se pudo guardar:', (e as Error).message);
      }
    }, 1000);
    this.guardadoPendiente.unref?.();
  }

  // -----------------------------------------------------------------------
  // Registro y sesión
  // -----------------------------------------------------------------------

  async registrar(
    usuario: string,
    clave: string,
    nombre: string,
    personaje: string,
  ): Promise<{ ok: boolean; error?: string; sesion?: Sesion }> {
    const errUsuario = validarUsuario(usuario);
    if (errUsuario) return { ok: false, error: errUsuario };
    const errClave = validarClave(clave);
    if (errClave) return { ok: false, error: errClave };

    const normalizado = usuario.trim().toLowerCase();
    if (this.porUsuario.has(normalizado)) {
      return { ok: false, error: 'Ese usuario ya está cogido. Prueba con otro.' };
    }

    const sal = randomBytes(32);
    const hash = await scryptAsync(clave, sal, LARGO_HASH);

    const cuenta: CuentaGuardada = {
      id: randomUUID(),
      usuario: usuario.trim(),
      usuarioNormalizado: normalizado,
      nombre: recortar(nombre || usuario, LIMITES.nombreMax) || usuario.trim(),
      avatar: null,
      personaje: personaje || 'candy',
      bio: '',
      creado: Date.now(),
      hash: hash.toString('hex'),
      sal: sal.toString('hex'),
      stats: { carreras: 0, victorias: 0, podios: 0, mejorVueltaMs: null, monedas: 0 },
      siguiendo: [],
      amigos: [],
      solicitudes: [],
    };

    this.cuentas.set(cuenta.id, cuenta);
    this.porUsuario.set(normalizado, cuenta.id);
    this.guardar();

    return { ok: true, sesion: this.abrirSesion(cuenta) };
  }

  async entrar(
    usuario: string,
    clave: string,
  ): Promise<{ ok: boolean; error?: string; sesion?: Sesion }> {
    const normalizado = usuario.trim().toLowerCase();

    // Freno a la fuerza bruta.
    const intento = this.intentos.get(normalizado);
    if (intento && intento.fallos >= 8 && Date.now() - intento.desde < 15 * 60 * 1000) {
      return {
        ok: false,
        error: 'Demasiados intentos fallidos. Espera unos minutos.',
      };
    }

    const id = this.porUsuario.get(normalizado);
    const cuenta = id ? this.cuentas.get(id) : undefined;

    // El mismo mensaje tanto si el usuario no existe como si la contraseña
    // falla: decir «ese usuario no existe» le confirma a alguien qué nombres
    // están registrados.
    const generico = 'Usuario o contraseña incorrectos.';

    if (!cuenta) {
      this.anotarFallo(normalizado);
      // Igualamos el coste aunque no haya cuenta: si contestáramos al
      // instante, el tiempo de respuesta delataría qué usuarios existen.
      await scryptAsync(clave, randomBytes(32), LARGO_HASH);
      return { ok: false, error: generico };
    }

    const hash = await scryptAsync(clave, Buffer.from(cuenta.sal, 'hex'), LARGO_HASH);
    const guardado = Buffer.from(cuenta.hash, 'hex');
    const coincide = hash.length === guardado.length && timingSafeEqual(hash, guardado);

    if (!coincide) {
      this.anotarFallo(normalizado);
      return { ok: false, error: generico };
    }

    this.intentos.delete(normalizado);
    return { ok: true, sesion: this.abrirSesion(cuenta) };
  }

  /** Cambia la clave de una sesión activa tras comprobar la clave actual. */
  async cambiarClave(
    token: string,
    claveActual: string,
    claveNueva: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const ref = this.sesiones.get(token);
    const cuenta = ref && Date.now() <= ref.expira ? this.cuentas.get(ref.id) : undefined;
    if (!cuenta) return { ok: false, error: 'Tu sesión caducó. Inicia sesión de nuevo.' };

    const intento = this.intentos.get(cuenta.usuarioNormalizado);
    if (intento && intento.fallos >= 8 && Date.now() - intento.desde < 15 * 60 * 1000) {
      return { ok: false, error: 'Demasiados intentos fallidos. Espera unos minutos.' };
    }

    const errClave = validarClave(claveNueva);
    if (errClave) return { ok: false, error: errClave };
    if (claveActual.length < LIMITES.claveMin || claveActual.length > LIMITES.claveMax) {
      this.anotarFallo(cuenta.usuarioNormalizado);
      return { ok: false, error: 'La contraseña actual no es correcta.' };
    }
    const hashActual = await scryptAsync(claveActual, Buffer.from(cuenta.sal, 'hex'), LARGO_HASH);
    const hashGuardado = Buffer.from(cuenta.hash, 'hex');
    if (hashActual.length !== hashGuardado.length || !timingSafeEqual(hashActual, hashGuardado)) {
      this.anotarFallo(cuenta.usuarioNormalizado);
      return { ok: false, error: 'La contraseña actual no es correcta.' };
    }

    const sal = randomBytes(32);
    const hash = await scryptAsync(claveNueva, sal, LARGO_HASH);
    cuenta.sal = sal.toString('hex');
    cuenta.hash = hash.toString('hex');
    this.intentos.delete(cuenta.usuarioNormalizado);
    this.guardar();
    return { ok: true };
  }

  /** Recupera la sesión de un token guardado. */
  reanudar(token: string): Sesion | null {
    const ref = this.sesiones.get(token);
    if (!ref) return null;
    if (Date.now() > ref.expira) {
      this.sesiones.delete(token);
      return null;
    }
    const cuenta = this.cuentas.get(ref.id);
    if (!cuenta) return null;
    return { token, perfil: this.perfilDe(cuenta), expira: ref.expira };
  }

  cerrarSesion(token: string): void {
    this.sesiones.delete(token);
  }

  cuentaPorToken(token: string | undefined): CuentaGuardada | null {
    if (!token) return null;
    const ref = this.sesiones.get(token);
    if (!ref || Date.now() > ref.expira) return null;
    return this.cuentas.get(ref.id) ?? null;
  }

  private abrirSesion(cuenta: CuentaGuardada): Sesion {
    const token = randomBytes(32).toString('hex');
    const expira = Date.now() + LIMITES.sesionDias * 24 * 60 * 60 * 1000;
    this.sesiones.set(token, { id: cuenta.id, expira });
    return { token, perfil: this.perfilDe(cuenta), expira };
  }

  private anotarFallo(usuario: string): void {
    const actual = this.intentos.get(usuario);
    if (!actual || Date.now() - actual.desde > 15 * 60 * 1000) {
      this.intentos.set(usuario, { fallos: 1, desde: Date.now() });
    } else {
      actual.fallos++;
    }
  }

  // -----------------------------------------------------------------------
  // Perfiles
  // -----------------------------------------------------------------------

  /** Convierte una cuenta en perfil público: sin hash, sin sal, sin nada privado. */
  perfilDe(cuenta: CuentaGuardada): PerfilPublico {
    let seguidores = 0;
    for (const otra of this.cuentas.values()) {
      if (otra.siguiendo.includes(cuenta.id)) seguidores++;
    }
    return {
      id: cuenta.id,
      usuario: cuenta.usuario,
      nombre: cuenta.nombre,
      avatar: cuenta.avatar,
      personaje: cuenta.personaje,
      bio: cuenta.bio,
      creado: cuenta.creado,
      stats: { ...cuenta.stats },
      seguidores,
      siguiendo: cuenta.siguiendo.length,
      presencia: this.presencias.get(cuenta.id) ?? 'desconectado',
    };
  }

  porId(id: string): CuentaGuardada | null {
    return this.cuentas.get(id) ?? null;
  }

  editar(
    cuenta: CuentaGuardada,
    cambios: { nombre?: string; bio?: string; avatar?: string | null; personaje?: string },
  ): PerfilPublico {
    if (typeof cambios.nombre === 'string') {
      const n = recortar(cambios.nombre, LIMITES.nombreMax);
      if (n) cuenta.nombre = n;
    }
    if (typeof cambios.bio === 'string') {
      cuenta.bio = recortar(cambios.bio, LIMITES.bioMax);
    }
    if (typeof cambios.personaje === 'string') {
      cuenta.personaje = recortar(cambios.personaje, 24);
    }
    if (cambios.avatar === null) {
      cuenta.avatar = null;
    } else if (typeof cambios.avatar === 'string') {
      // Solo imágenes en data URL y con un tamaño razonable: así no se puede
      // colar una URL externa (que filtraría la IP de quien la mire) ni
      // reventar el archivo con una foto sin comprimir.
      const ok =
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cambios.avatar) &&
        cambios.avatar.length <= LIMITES.avatarMax;
      if (ok) cuenta.avatar = cambios.avatar;
    }
    this.guardar();
    return this.perfilDe(cuenta);
  }

  /** Busca por usuario o por nombre. */
  buscar(texto: string, limite = 12): PerfilPublico[] {
    const q = texto.trim().toLowerCase();
    if (q.length < 2) return [];
    const resultado: PerfilPublico[] = [];
    for (const c of this.cuentas.values()) {
      if (c.usuarioNormalizado.includes(q) || c.nombre.toLowerCase().includes(q)) {
        resultado.push(this.perfilDe(c));
        if (resultado.length >= limite) break;
      }
    }
    return resultado;
  }

  /** Suma el resultado de una carrera a las estadísticas del perfil. */
  registrarCarrera(
    cuenta: CuentaGuardada,
    datos: { posicion: number; monedas: number; mejorVueltaMs: number | null },
  ): PerfilPublico {
    const s = cuenta.stats;
    s.carreras += 1;
    if (datos.posicion === 1) s.victorias += 1;
    if (datos.posicion <= 3) s.podios += 1;
    s.monedas += Math.max(0, Math.min(999, Math.floor(datos.monedas)));
    if (
      datos.mejorVueltaMs !== null &&
      datos.mejorVueltaMs > 0 &&
      (s.mejorVueltaMs === null || datos.mejorVueltaMs < s.mejorVueltaMs)
    ) {
      s.mejorVueltaMs = Math.round(datos.mejorVueltaMs);
    }
    this.guardar();
    return this.perfilDe(cuenta);
  }

  // -----------------------------------------------------------------------
  // Presencia
  // -----------------------------------------------------------------------

  marcarPresencia(id: string, estado: Presencia): void {
    if (estado === 'desconectado') this.presencias.delete(id);
    else this.presencias.set(id, estado);
  }

  presenciaDe(id: string): Presencia {
    return this.presencias.get(id) ?? 'desconectado';
  }

  // -----------------------------------------------------------------------
  // Conversaciones
  // -----------------------------------------------------------------------

  claveConversacion(a: string, b: string): string {
    return [a, b].sort().join('|');
  }

  conversacion(a: string, b: string): Conversacion {
    const clave = this.claveConversacion(a, b);
    let conv = this.conversaciones.get(clave);
    if (!conv) {
      conv = { clave, mensajes: [], leidoHasta: {} };
      this.conversaciones.set(clave, conv);
    }
    return conv;
  }

  anotarMensaje(a: string, b: string, autor: string, texto: string): Conversacion['mensajes'][0] {
    const conv = this.conversacion(a, b);
    const mensaje = {
      id: randomUUID(),
      autor,
      texto,
      enviado: Date.now(),
    };
    conv.mensajes.push(mensaje);
    // Historial acotado: el chat de un juego no necesita ser un archivo
    // histórico, y así el archivo no crece sin control.
    if (conv.mensajes.length > LIMITES.historialMax) {
      conv.mensajes.splice(0, conv.mensajes.length - LIMITES.historialMax);
    }
    this.guardar();
    return mensaje;
  }

  marcarLeido(quien: string, conQuien: string): void {
    const conv = this.conversacion(quien, conQuien);
    conv.leidoHasta[quien] = Date.now();
    this.guardar();
  }

  sinLeer(quien: string, conQuien: string): number {
    const conv = this.conversacion(quien, conQuien);
    const desde = conv.leidoHasta[quien] ?? 0;
    return conv.mensajes.filter((m) => m.autor !== quien && m.enviado > desde).length;
  }

  get stats(): { cuentas: number; conversaciones: number; enLinea: number } {
    return {
      cuentas: this.cuentas.size,
      conversaciones: this.conversaciones.size,
      enLinea: this.presencias.size,
    };
  }
}

function recortar(texto: unknown, max: number): string {
  if (typeof texto !== 'string') return '';
  // Fuera los caracteres de control: no aportan nada y rompen la interfaz.
  return texto.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}
