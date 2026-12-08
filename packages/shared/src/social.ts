/**
 * Cuentas, amigos y chat.
 *
 * Principio que manda sobre todo lo demás: **la cuenta es opcional**. Se puede
 * abrir el juego y correr sin registrarse, exactamente igual que hasta ahora.
 * Iniciar sesión solo añade cosas (perfil que te sigue entre dispositivos,
 * amigos, chat, seguidores); nunca quita ni bloquea nada.
 *
 * Por eso aquí no hay ningún tipo que el juego necesite para funcionar: todo
 * esto vive aparte y el resto del código no se entera de si hay sesión o no.
 */

/** Perfil público: lo que puede ver cualquiera. */
export interface PerfilPublico {
  id: string;
  /** Nombre de usuario único, en minúsculas. Es el que se busca. */
  usuario: string;
  /** Nombre que se muestra. Puede repetirse y llevar mayúsculas. */
  nombre: string;
  /** Foto como data URL, o null. */
  avatar: string | null;
  /** Personaje favorito. */
  personaje: string;
  bio: string;
  creado: number;
  /** Estadísticas que el servidor da por buenas. */
  stats: EstadisticasPerfil;
  seguidores: number;
  siguiendo: number;
  /** Estado de conexión. */
  presencia: Presencia;
}

export interface EstadisticasPerfil {
  carreras: number;
  victorias: number;
  podios: number;
  mejorVueltaMs: number | null;
  monedas: number;
}

export type Presencia = 'desconectado' | 'conectado' | 'en-carrera';

/** Cómo me relaciono con otro perfil. */
export interface RelacionConPerfil {
  loSigo: boolean;
  meSigue: boolean;
  amistad: 'ninguna' | 'pendiente-enviada' | 'pendiente-recibida' | 'amigos';
}

export interface PerfilConRelacion extends PerfilPublico {
  relacion: RelacionConPerfil;
}

/** Resumen de un amigo, para la lista. */
export interface ResumenAmigo {
  id: string;
  usuario: string;
  nombre: string;
  avatar: string | null;
  presencia: Presencia;
  /** Mensajes sin leer de esta conversación. */
  sinLeer: number;
  /** Último mensaje, para la vista previa. */
  ultimoMensaje: string | null;
  ultimaActividad: number;
}

/** Solicitud de amistad pendiente. */
export interface SolicitudAmistad {
  de: PerfilPublico;
  enviada: number;
}

/** Un mensaje de chat. */
export interface Mensaje {
  id: string;
  /** Id del perfil que lo envió. */
  autor: string;
  texto: string;
  enviado: number;
}

/** Sesión abierta, tal y como la ve el cliente. */
export interface Sesion {
  token: string;
  perfil: PerfilPublico;
  expira: number;
}

// ---------------------------------------------------------------------------
// Límites
// ---------------------------------------------------------------------------

export const LIMITES = {
  usuarioMin: 3,
  usuarioMax: 16,
  nombreMax: 20,
  bioMax: 160,
  claveMin: 6,
  claveMax: 128,
  mensajeMax: 400,
  /** Mensajes guardados por conversación. */
  historialMax: 200,
  /** Mensajes por minuto y persona. */
  mensajesPorMinuto: 30,
  /** Máximo de amigos. */
  amigosMax: 200,
  /** Tamaño máximo del avatar en caracteres de data URL (~40 KB). */
  avatarMax: 60000,
  /** Duración de la sesión. */
  sesionDias: 60,
} as const;

/** ¿Es válido este nombre de usuario? Devuelve el motivo si no lo es. */
export function validarUsuario(usuario: string): string | null {
  const u = usuario.trim();
  if (u.length < LIMITES.usuarioMin) {
    return `El usuario necesita al menos ${LIMITES.usuarioMin} letras.`;
  }
  if (u.length > LIMITES.usuarioMax) {
    return `El usuario no puede pasar de ${LIMITES.usuarioMax} letras.`;
  }
  // Solo letras, números, guion y guion bajo: así el nombre se puede dictar,
  // escribir en cualquier teclado y meter en una URL sin escapar nada.
  if (!/^[a-zA-Z0-9_-]+$/.test(u)) {
    return 'El usuario solo puede llevar letras, números, guion y guion bajo.';
  }
  return null;
}

/** ¿Es válida esta contraseña? Devuelve el motivo si no lo es. */
export function validarClave(clave: string): string | null {
  if (clave.length < LIMITES.claveMin) {
    return `La contraseña necesita al menos ${LIMITES.claveMin} caracteres.`;
  }
  if (clave.length > LIMITES.claveMax) return 'Esa contraseña es demasiado larga.';
  return null;
}

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------

/** Lo que envía el cliente. */
export const CUENTA = {
  registrar: 'cuenta:registrar',
  entrar: 'cuenta:entrar',
  cambiarClave: 'cuenta:cambiar-clave',
  reanudar: 'cuenta:reanudar',
  salir: 'cuenta:salir',
  editar: 'cuenta:editar',
  buscar: 'cuenta:buscar',
  verPerfil: 'cuenta:ver-perfil',
  /*
    Aqui habia un `registrarCarrera` con el que el cliente mandaba su
    puesto y sus monedas para que se le apuntaran en el perfil. Esta
    quitado: lo que uno dice de si mismo no es un resultado. Las
    estadisticas publicas las escribe ahora el servidor al terminar la
    carrera que ha simulado el, en `anotarResultadosEnPerfiles`, y manda
    el perfil actualizado por `SOCIAL_SRV.perfil`.
  */
} as const;

export const SOCIAL = {
  seguir: 'social:seguir',
  dejarDeSeguir: 'social:dejar-de-seguir',
  pedirAmistad: 'social:pedir-amistad',
  responderAmistad: 'social:responder-amistad',
  quitarAmigo: 'social:quitar-amigo',
  listaAmigos: 'social:lista-amigos',
  solicitudes: 'social:solicitudes',
  enviarMensaje: 'social:enviar-mensaje',
  historial: 'social:historial',
  marcarLeido: 'social:marcar-leido',
} as const;

/** Lo que envía el servidor. */
export const SOCIAL_SRV = {
  sesion: 'socialsrv:sesion',
  amigos: 'socialsrv:amigos',
  solicitudes: 'socialsrv:solicitudes',
  mensaje: 'socialsrv:mensaje',
  historial: 'socialsrv:historial',
  presencia: 'socialsrv:presencia',
  /**
   * Perfil actualizado, empujado por el servidor.
   *
   * Hace falta porque el jugador ya no se apunta sus propias carreras: se
   * las apunta el servidor, y sin esto el menu seguiria ensenando las
   * estadisticas de cuando entro hasta que cerrara y volviera a abrir. Se
   * manda al acabar la carrera, a los sockets de esa cuenta.
   */
  perfil: 'socialsrv:perfil',
  error: 'socialsrv:error',
} as const;

export interface RespuestaCuenta {
  ok: boolean;
  error?: string;
  sesion?: Sesion;
}
