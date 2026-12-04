/**
 * Amigos, seguidores y chat.
 *
 * Dos relaciones distintas a propósito, porque sirven para cosas distintas:
 *
 * - **Seguir** es unilateral y no necesita permiso. Sigues a alguien para ver
 *   cómo le va; esa persona no tiene que hacer nada.
 * - **Amistad** es mutua y hay que aceptarla. Solo los amigos pueden
 *   escribirse. Eso es lo que evita que un desconocido te mande mensajes.
 *
 * Mezclar ambas cosas en una sola relación es el error habitual: o acabas
 * pidiendo permiso para algo que no lo necesita, o acabas dejando que
 * cualquiera te escriba.
 */

import {
  LIMITES,
  type Mensaje,
  type PerfilConRelacion,
  type RelacionConPerfil,
  type ResumenAmigo,
  type SolicitudAmistad,
} from '@candy-car/shared';
import type { AlmacenCuentas } from './cuentas.js';

/** Cuenta tal y como la devuelve el almacén (su forma interna). */
type Cuenta = NonNullable<ReturnType<AlmacenCuentas['porId']>>;

export class Social {
  /** Control de ritmo del chat: id -> marcas de tiempo del último minuto. */
  private ritmo = new Map<string, number[]>();

  constructor(private readonly almacen: AlmacenCuentas) {}

  // -----------------------------------------------------------------------
  // Seguir
  // -----------------------------------------------------------------------

  seguir(yo: Cuenta, objetivoId: string): { ok: boolean; error?: string } {
    if (objetivoId === yo.id) return { ok: false, error: 'No puedes seguirte a ti mismo.' };
    const objetivo = this.almacen.porId(objetivoId);
    if (!objetivo) return { ok: false, error: 'Ese perfil no existe.' };
    if (yo.siguiendo.includes(objetivoId)) return { ok: true };
    if (yo.siguiendo.length >= 500) {
      return { ok: false, error: 'Sigues a demasiada gente.' };
    }
    yo.siguiendo.push(objetivoId);
    return { ok: true };
  }

  dejarDeSeguir(yo: Cuenta, objetivoId: string): void {
    const i = yo.siguiendo.indexOf(objetivoId);
    if (i >= 0) yo.siguiendo.splice(i, 1);
  }

  // -----------------------------------------------------------------------
  // Amistad
  // -----------------------------------------------------------------------

  pedirAmistad(yo: Cuenta, objetivoId: string): { ok: boolean; error?: string; aceptada?: boolean } {
    if (objetivoId === yo.id) {
      return { ok: false, error: 'No puedes mandarte una solicitud a ti mismo.' };
    }
    const objetivo = this.almacen.porId(objetivoId);
    if (!objetivo) return { ok: false, error: 'Ese perfil no existe.' };
    if (yo.amigos.includes(objetivoId)) return { ok: true, aceptada: true };
    if (yo.amigos.length >= LIMITES.amigosMax) {
      return { ok: false, error: 'Has llegado al máximo de amigos.' };
    }

    // Si esa persona ya te la había enviado, la petición se convierte en
    // aceptación: es lo que espera cualquiera que se cruce las solicitudes.
    if (yo.solicitudes.includes(objetivoId)) {
      this.quitarSolicitud(yo, objetivoId);
      yo.amigos.push(objetivoId);
      objetivo.amigos.push(yo.id);
      return { ok: true, aceptada: true };
    }

    if (objetivo.solicitudes.includes(yo.id)) return { ok: true };
    if (objetivo.solicitudes.length >= 100) {
      return { ok: false, error: 'Esa persona tiene demasiadas solicitudes pendientes.' };
    }
    objetivo.solicitudes.push(yo.id);
    return { ok: true };
  }

  responderAmistad(
    yo: Cuenta,
    deId: string,
    aceptar: boolean,
  ): { ok: boolean; error?: string } {
    if (!yo.solicitudes.includes(deId)) {
      return { ok: false, error: 'Esa solicitud ya no está.' };
    }
    this.quitarSolicitud(yo, deId);
    if (!aceptar) return { ok: true };

    const otro = this.almacen.porId(deId);
    if (!otro) return { ok: false, error: 'Ese perfil ya no existe.' };
    if (!yo.amigos.includes(deId)) yo.amigos.push(deId);
    if (!otro.amigos.includes(yo.id)) otro.amigos.push(yo.id);
    return { ok: true };
  }

  quitarAmigo(yo: Cuenta, otroId: string): void {
    const i = yo.amigos.indexOf(otroId);
    if (i >= 0) yo.amigos.splice(i, 1);
    const otro = this.almacen.porId(otroId);
    if (otro) {
      const j = otro.amigos.indexOf(yo.id);
      if (j >= 0) otro.amigos.splice(j, 1);
    }
  }

  private quitarSolicitud(cuenta: Cuenta, deId: string): void {
    const i = cuenta.solicitudes.indexOf(deId);
    if (i >= 0) cuenta.solicitudes.splice(i, 1);
  }

  // -----------------------------------------------------------------------
  // Listas
  // -----------------------------------------------------------------------

  listaAmigos(yo: Cuenta): ResumenAmigo[] {
    const lista: ResumenAmigo[] = [];
    for (const id of yo.amigos) {
      const amigo = this.almacen.porId(id);
      if (!amigo) continue;
      const conv = this.almacen.conversacion(yo.id, id);
      const ultimo = conv.mensajes[conv.mensajes.length - 1];
      lista.push({
        id: amigo.id,
        usuario: amigo.usuario,
        nombre: amigo.nombre,
        avatar: amigo.avatar,
        presencia: this.almacen.presenciaDe(amigo.id),
        sinLeer: this.almacen.sinLeer(yo.id, id),
        ultimoMensaje: ultimo ? ultimo.texto.slice(0, 60) : null,
        ultimaActividad: ultimo?.enviado ?? 0,
      });
    }

    // Primero quien tiene mensajes sin leer, luego quien está conectado y por
    // último por actividad reciente: es el orden en que uno los busca.
    return lista.sort((a, b) => {
      if (a.sinLeer !== b.sinLeer) return b.sinLeer - a.sinLeer;
      const conectadoA = a.presencia !== 'desconectado' ? 1 : 0;
      const conectadoB = b.presencia !== 'desconectado' ? 1 : 0;
      if (conectadoA !== conectadoB) return conectadoB - conectadoA;
      return b.ultimaActividad - a.ultimaActividad;
    });
  }

  solicitudesDe(yo: Cuenta): SolicitudAmistad[] {
    return yo.solicitudes
      .map((id) => {
        const c = this.almacen.porId(id);
        return c ? { de: this.almacen.perfilDe(c), enviada: 0 } : null;
      })
      .filter((s): s is SolicitudAmistad => s !== null);
  }

  /** Perfil de otra persona, con en qué punto estamos con ella. */
  perfilCon(yo: Cuenta | null, objetivoId: string): PerfilConRelacion | null {
    const objetivo = this.almacen.porId(objetivoId);
    if (!objetivo) return null;

    const relacion: RelacionConPerfil = yo
      ? {
          loSigo: yo.siguiendo.includes(objetivo.id),
          meSigue: objetivo.siguiendo.includes(yo.id),
          amistad: yo.amigos.includes(objetivo.id)
            ? 'amigos'
            : objetivo.solicitudes.includes(yo.id)
              ? 'pendiente-enviada'
              : yo.solicitudes.includes(objetivo.id)
                ? 'pendiente-recibida'
                : 'ninguna',
        }
      : { loSigo: false, meSigue: false, amistad: 'ninguna' };

    return { ...this.almacen.perfilDe(objetivo), relacion };
  }

  // -----------------------------------------------------------------------
  // Chat
  // -----------------------------------------------------------------------

  /**
   * Envía un mensaje. Solo entre amigos: sin esa condición, cualquiera podría
   * escribir a cualquiera y el chat se llenaría de spam el primer día.
   */
  enviarMensaje(
    yo: Cuenta,
    paraId: string,
    texto: string,
  ): { ok: boolean; error?: string; mensaje?: Mensaje } {
    if (!yo.amigos.includes(paraId)) {
      return { ok: false, error: 'Solo puedes escribir a tus amigos.' };
    }
    const destino = this.almacen.porId(paraId);
    if (!destino) return { ok: false, error: 'Ese perfil ya no existe.' };

    const limpio = limpiarTexto(texto);
    if (!limpio) return { ok: false, error: 'El mensaje está vacío.' };

    if (!this.permitirPorRitmo(yo.id)) {
      return { ok: false, error: 'Vas demasiado rápido. Espera un momento.' };
    }

    const guardado = this.almacen.anotarMensaje(yo.id, paraId, yo.id, limpio);
    return { ok: true, mensaje: guardado };
  }

  historial(yo: Cuenta, conId: string, limite = 60): Mensaje[] {
    if (!yo.amigos.includes(conId)) return [];
    const conv = this.almacen.conversacion(yo.id, conId);
    return conv.mensajes.slice(-limite);
  }

  /** Ventana deslizante de un minuto. */
  private permitirPorRitmo(id: string): boolean {
    const ahora = Date.now();
    const marcas = (this.ritmo.get(id) ?? []).filter((t) => ahora - t < 60_000);
    if (marcas.length >= LIMITES.mensajesPorMinuto) {
      this.ritmo.set(id, marcas);
      return false;
    }
    marcas.push(ahora);
    this.ritmo.set(id, marcas);
    return true;
  }

  /** Ids de los amigos conectados, para avisarles de cambios de presencia. */
  amigosDe(yo: Cuenta): string[] {
    return [...yo.amigos];
  }
}

/**
 * Limpia el texto de un mensaje.
 *
 * No se escapa HTML aquí: React ya lo hace al pintar, y escapar dos veces
 * mostraría «&amp;» en pantalla. Lo que sí se quita son los caracteres de
 * control y los saltos de línea de más, que sirven para reventar la interfaz
 * mandando un mensaje de mil líneas vacías.
 */
function limpiarTexto(texto: unknown): string {
  if (typeof texto !== 'string') return '';
  return texto
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, LIMITES.mensajeMax);
}
