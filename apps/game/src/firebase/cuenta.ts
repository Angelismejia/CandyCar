/**
 * Registro, acceso y perfil del jugador con Firebase Authentication.
 *
 * Las contraseñas **nunca pasan por este código ni por Firestore**: se las
 * entregamos directamente a Firebase Authentication, que es quien las guarda
 * (hasheadas, en su infraestructura) y quien las comprueba. Nosotros solo
 * recibimos un usuario ya identificado.
 *
 * Firebase quiere un correo para entrar. Como en un juego apetece más un
 * nombre de usuario, se guarda la equivalencia `usuario -> correo` en una
 * colección pública de solo lectura, y al entrar se traduce. El jugador
 * escribe «candy», no «candy@...».
 */

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { LIMITES, validarClave, validarUsuario } from '@candy-car/shared';
import { auth, db, firebaseActivo, MOTIVO_SIN_FIREBASE } from './config.js';

/** Perfil guardado en Firestore. Aquí no hay ni rastro de la contraseña. */
export interface PerfilNube {
  uid: string;
  usuario: string;
  nombre: string;
  avatar: string | null;
  personaje: string;
  bio: string;
  creado: number;
  stats: {
    carreras: number;
    victorias: number;
    podios: number;
    mejorVueltaMs: number | null;
    monedas: number;
  };
  /**
   * El usuario otra vez, en minúsculas.
   *
   * Firestore no sabe buscar ignorando mayúsculas, así que se guarda una
   * copia ya normalizada y se busca sobre ella. Duplicar un campo corto sale
   * mucho más barato que traerse todos los perfiles para filtrarlos aquí.
   */
  usuarioMinus: string;
  /**
   * El nombre visible, también en minúsculas, para poder buscarlo sin
   * distinguir mayúsculas. Es opcional porque los perfiles creados antes de
   * añadirlo no lo tienen.
   */
  nombreMinus?: string;
  /** Última vez que se vio conectado, en milisegundos. */
  ultimaActividad?: number;
}

export interface Resultado<T = void> {
  ok: boolean;
  error?: string;
  dato?: T;
}

/**
 * Correo interno a partir del usuario.
 *
 * Firebase exige un correo; el jugador no tiene por qué tener uno ni querer
 * darlo. Se fabrica uno con un dominio que no existe para nadie más. El
 * inconveniente honesto: sin correo de verdad no se puede recuperar la
 * contraseña, así que la pantalla ofrece poner uno opcional.
 */
function correoDe(usuario: string): string {
  return `${usuario.trim().toLowerCase()}@jugadores.candycar.local`;
}

function traducirError(e: unknown): string {
  const codigo = (e as { code?: string })?.code ?? '';
  switch (codigo) {
    case 'auth/email-already-in-use':
      return 'Ese usuario ya está cogido. Prueba con otro.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      // El mismo mensaje en los tres casos: decir «ese usuario no existe»
      // le confirmaría a cualquiera qué nombres están registrados.
      return 'Usuario o contraseña incorrectos.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos.';
    case 'auth/network-request-failed':
      return 'No hay conexión con el servidor de cuentas.';
    case 'auth/weak-password':
      return `La contraseña necesita al menos ${LIMITES.claveMin} caracteres.`;
    default:
      return 'No se ha podido completar. Inténtalo otra vez.';
  }
}

// ---------------------------------------------------------------------------
// Registro y acceso
// ---------------------------------------------------------------------------

export async function registrar(datos: {
  usuario: string;
  clave: string;
  nombre?: string;
  personaje?: string;
  /** Correo real, opcional, solo para poder recuperar la contraseña. */
  correoReal?: string;
}): Promise<Resultado<PerfilNube>> {
  const a = auth();
  const base = db();
  if (!a || !base) return { ok: false, error: MOTIVO_SIN_FIREBASE };

  const errUsuario = validarUsuario(datos.usuario);
  if (errUsuario) return { ok: false, error: errUsuario };
  const errClave = validarClave(datos.clave);
  if (errClave) return { ok: false, error: errClave };

  const usuario = datos.usuario.trim();
  const clave = usuario.toLowerCase();

  // ¿Está cogido? La comprobación de verdad la hace la regla de Firestore,
  // que impide escribir sobre un nombre ya reservado; esto solo evita el
  // viaje de ida y vuelta en el caso normal.
  const reserva = await getDoc(doc(base, 'usuarios', clave));
  if (reserva.exists()) return { ok: false, error: 'Ese usuario ya está cogido.' };

  try {
    const credencial = await createUserWithEmailAndPassword(
      a,
      datos.correoReal?.trim() || correoDe(usuario),
      datos.clave,
    );
    const uid = credencial.user.uid;

    const nombre = (datos.nombre || usuario).slice(0, LIMITES.nombreMax);
    const perfil: PerfilNube = {
      uid,
      usuario,
      nombre,
      avatar: null,
      personaje: datos.personaje || 'candy',
      bio: '',
      creado: Date.now(),
      stats: { carreras: 0, victorias: 0, podios: 0, mejorVueltaMs: null, monedas: 0 },
      usuarioMinus: clave,
      nombreMinus: nombre.toLowerCase(),
      ultimaActividad: Date.now(),
    };

    // Reserva del nombre y perfil en una sola transacción: si el nombre se lo
    // lleva otro entre medias, no queda un perfil a medio hacer.
    await runTransaction(base, async (tx) => {
      const refNombre = doc(base, 'usuarios', clave);
      const actual = await tx.get(refNombre);
      if (actual.exists()) throw new Error('usuario-ocupado');
      tx.set(refNombre, { uid, correo: credencial.user.email, creado: serverTimestamp() });
      tx.set(doc(base, 'perfiles', uid), { ...perfil, actualizado: serverTimestamp() });
    });

    await updateProfile(credencial.user, { displayName: perfil.nombre });
    return { ok: true, dato: perfil };
  } catch (e) {
    if ((e as Error)?.message === 'usuario-ocupado') {
      return { ok: false, error: 'Ese usuario ya está cogido.' };
    }
    return { ok: false, error: traducirError(e) };
  }
}

export async function entrar(usuario: string, clave: string): Promise<Resultado<PerfilNube>> {
  const a = auth();
  const base = db();
  if (!a || !base) return { ok: false, error: MOTIVO_SIN_FIREBASE };

  const limpio = usuario.trim();
  // Se admite entrar con el usuario o con el correo real, si lo puso.
  const esCorreo = limpio.includes('@');

  let correo = esCorreo ? limpio : correoDe(limpio);
  if (!esCorreo) {
    const reserva = await getDoc(doc(base, 'usuarios', limpio.toLowerCase()));
    const guardado = reserva.data()?.correo as string | undefined;
    if (guardado) correo = guardado;
  }

  try {
    const credencial = await signInWithEmailAndPassword(a, correo, clave);
    const perfil = await leerPerfil(credencial.user.uid);
    return { ok: true, dato: perfil ?? undefined };
  } catch (e) {
    return { ok: false, error: traducirError(e) };
  }
}

export async function salir(): Promise<void> {
  const a = auth();
  if (a) await signOut(a);
}

/**
 * Entrar con Google.
 *
 * No hay contraseña que inventar ni que recordar, y es la vía más cómoda en
 * el móvil. Si es la primera vez, se le crea el perfil al vuelo.
 *
 * Se usa ventana emergente y no redirección porque la redirección se lleva al
 * jugador fuera del juego y, al volver, Three.js tiene que reconstruir la
 * escena entera.
 */
export async function entrarConGoogle(personaje = 'candy'): Promise<Resultado<PerfilNube>> {
  const a = auth();
  const base = db();
  if (!a || !base) return { ok: false, error: MOTIVO_SIN_FIREBASE };

  try {
    const proveedor = new GoogleAuthProvider();
    const credencial = await signInWithPopup(a, proveedor);
    const perfil = await asegurarPerfil(credencial.user, personaje);
    return { ok: true, dato: perfil };
  } catch (e) {
    const codigo = (e as { code?: string })?.code ?? '';
    if (codigo === 'auth/popup-closed-by-user' || codigo === 'auth/cancelled-popup-request') {
      return { ok: false, error: 'Has cerrado la ventana de Google.' };
    }
    if (codigo === 'auth/popup-blocked') {
      return { ok: false, error: 'El navegador ha bloqueado la ventana. Permítela y repite.' };
    }
    return { ok: false, error: traducirError(e) };
  }
}

/** Envía el correo de recuperación. Solo sirve si se registró con uno real. */
export async function recuperarClave(correo: string): Promise<Resultado> {
  const a = auth();
  if (!a) return { ok: false, error: MOTIVO_SIN_FIREBASE };
  if (!correo.includes('@')) {
    return {
      ok: false,
      error: 'Para recuperar la contraseña hace falta el correo con el que te registraste.',
    };
  }
  try {
    await sendPasswordResetEmail(a, correo.trim());
    return { ok: true };
  } catch (e) {
    return { ok: false, error: traducirError(e) };
  }
}

/** Avisa cada vez que se entra o se sale. Devuelve la función para dejar de escuchar. */
export function observarSesion(cb: (usuario: User | null) => void): () => void {
  const a = auth();
  if (!a) {
    cb(null);
    return () => undefined;
  }
  return onAuthStateChanged(a, cb);
}

export function usuarioActual(): User | null {
  return auth()?.currentUser ?? null;
}

export { firebaseActivo };

// ---------------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------------

export async function leerPerfil(uid: string): Promise<PerfilNube | null> {
  const base = db();
  if (!base) return null;
  const instantanea = await getDoc(doc(base, 'perfiles', uid));
  return instantanea.exists() ? (instantanea.data() as PerfilNube) : null;
}

export async function editarPerfil(
  uid: string,
  cambios: Partial<Pick<PerfilNube, 'nombre' | 'bio' | 'avatar' | 'personaje'>>,
): Promise<Resultado> {
  const base = db();
  if (!base) return { ok: false, error: MOTIVO_SIN_FIREBASE };

  const limpio: Record<string, unknown> = {};
  if (typeof cambios.nombre === 'string') {
    const nombre = cambios.nombre.trim().slice(0, LIMITES.nombreMax);
    limpio.nombre = nombre;
    limpio.nombreMinus = nombre.toLowerCase();
  }
  if (typeof cambios.bio === 'string') limpio.bio = cambios.bio.trim().slice(0, LIMITES.bioMax);
  if (typeof cambios.personaje === 'string') limpio.personaje = cambios.personaje.slice(0, 24);
  if (cambios.avatar === null) limpio.avatar = null;
  else if (typeof cambios.avatar === 'string') {
    // Solo imágenes en data URL y acotadas: una URL externa filtraría la IP
    // de quien mire el perfil, y una foto sin comprimir inflaría el documento.
    const valido =
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cambios.avatar) &&
      cambios.avatar.length <= LIMITES.avatarMax;
    if (valido) limpio.avatar = cambios.avatar;
  }
  if (Object.keys(limpio).length === 0) return { ok: true };

  try {
    await updateDoc(doc(base, 'perfiles', uid), { ...limpio, actualizado: serverTimestamp() });
    return { ok: true };
  } catch {
    return { ok: false, error: 'No se pudo guardar el perfil.' };
  }
}

/** Crea el perfil si falta (por ejemplo, tras entrar con Google). */
export async function asegurarPerfil(user: User, personaje = 'candy'): Promise<PerfilNube> {
  const existente = await leerPerfil(user.uid);
  if (existente) return existente;

  const base = db()!;
  const usuario = (user.email?.split('@')[0] ?? `piloto${user.uid.slice(0, 5)}`).slice(
    0,
    LIMITES.usuarioMax,
  );
  const nombre = user.displayName || usuario;
  const perfil: PerfilNube = {
    uid: user.uid,
    usuario,
    nombre,
    avatar: null,
    personaje,
    bio: '',
    creado: Date.now(),
    stats: { carreras: 0, victorias: 0, podios: 0, mejorVueltaMs: null, monedas: 0 },
    usuarioMinus: usuario.toLowerCase(),
    nombreMinus: nombre.toLowerCase(),
    ultimaActividad: Date.now(),
  };
  await setDoc(doc(base, 'perfiles', user.uid), { ...perfil, actualizado: serverTimestamp() });
  return perfil;
}
