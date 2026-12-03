/**
 * Contrato de red entre el juego, el servidor y el mando del telefono.
 *
 * Esta todo en el paquete compartido para que los tres lados usen literalmente
 * los mismos nombres de evento y las mismas formas de datos. Un typo en el
 * nombre de un evento es el error mas tonto y mas dificil de depurar de
 * cualquier proyecto con WebSockets: aqui el compilador lo caza.
 */

import type { InputState } from './types.js';

// ---------------------------------------------------------------------------
// Emparejamiento
// ---------------------------------------------------------------------------

/** Lo que el servidor devuelve al abrir una sesion de emparejamiento. */
export interface PairingSessionInfo {
  /** Identificador de la sesion. El PC lo conserva; nunca viaja en el QR. */
  sessionId: string;
  /** Codigo de 6 digitos para teclear a mano si el QR falla. */
  code: string;
  /** URL completa que codifica el QR. Debe ser alcanzable desde el movil. */
  controllerUrl: string;
  /** Marca de tiempo (ms) en la que el codigo caduca. */
  expiresAt: number;
  /**
   * true si la URL es un contexto seguro (https).
   * Importante: los sensores de movimiento del telefono SOLO funcionan en
   * contexto seguro. Si es false, el mando ofrecera el volante tactil.
   */
  secure: boolean;
}

/** Un hueco de jugador al que se puede enganchar un mando. */
export interface ControllerSlot {
  /** Identificador del hueco: coincide con el id del corredor. */
  slotId: string;
  label: string;
  /** Id del socket del mando que lo ocupa, o null si esta libre. */
  takenBy: string | null;
}

/** Estado que el movil muestra en pantalla durante la carrera. */
export interface ControllerTelemetry {
  speedKmh: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  characterName: string;
  characterColor: string;
  phase: string;
  nitro: number;
  /** Latencia medida de ida y vuelta, en ms. */
  pingMs: number;
}

// ---------------------------------------------------------------------------
// Mensajes del mando
// ---------------------------------------------------------------------------

/**
 * Una entrada del mando.
 *
 * `seq` y `t` no son decorativos:
 *  - `seq` permite descartar paquetes que llegan desordenados (con WebSocket
 *    es raro, pero tras una reconexion pasa).
 *  - `t` es el reloj del movil, y sirve para medir latencia y para detectar
 *    entradas rancias: si la ultima que tenemos es de hace medio segundo, hay
 *    que soltar el acelerador en vez de seguir acelerando a ciegas.
 */
export interface ControllerInputMessage {
  seq: number;
  t: number;
  input: InputState;
}

export type ControllerSource = 'sensor' | 'tactil' | 'deslizador';

export interface ControllerHello {
  /** Codigo de 6 digitos o token de reconexion. */
  code: string;
  /** Nombre que el jugador pone en el movil. */
  name: string;
  /** Como esta controlando: sensores o alternativa tactil. */
  source: ControllerSource;
}

export interface ControllerJoinResult {
  ok: boolean;
  error?: string;
  /** Token para reconectar sin volver a escanear el QR. */
  token?: string;
  slotId?: string;
  characterName?: string;
  characterColor?: string;
}

// ---------------------------------------------------------------------------
// Nombres de evento
// ---------------------------------------------------------------------------

/** Eventos que emite el PC (el juego). */
export const JUEGO = {
  /** Pide al servidor abrir una sesion de emparejamiento. */
  crearSesion: 'juego:crear-sesion',
  /** Cierra la sesion (al salir de la pantalla de conexion). */
  cerrarSesion: 'juego:cerrar-sesion',
  /** Informa al mando de velocidad, posicion y vuelta. */
  telemetria: 'juego:telemetria',
  /** Avisa de que la partida se ha pausado o reanudado. */
  pausa: 'juego:pausa',
} as const;

/** Eventos que emite el telefono (el mando). */
export const MANDO = {
  /** Se presenta con el codigo de emparejamiento. */
  unirse: 'mando:unirse',
  /** Envia su estado de volante y botones. */
  entrada: 'mando:entrada',
  /** Medida de latencia. */
  ping: 'mando:ping',
  /** El jugador ha pulsado pausa en el movil. */
  pausa: 'mando:pausa',
} as const;

/** Eventos que emite el servidor. */
export const SERVIDOR = {
  sesionCreada: 'servidor:sesion-creada',
  mandoConectado: 'servidor:mando-conectado',
  mandoDesconectado: 'servidor:mando-desconectado',
  /** Reenvia al PC la entrada del mando. */
  entradaMando: 'servidor:entrada-mando',
  telemetria: 'servidor:telemetria',
  pong: 'servidor:pong',
  error: 'servidor:error',
} as const;

// ---------------------------------------------------------------------------
// Ajustes del volante
// ---------------------------------------------------------------------------

export interface SteeringSettings {
  /** Grados de giro del telefono que equivalen a volante a tope. */
  maxAngleDeg: number;
  /** Grados de holgura en el centro, para que no tiemble el volante. */
  deadzoneDeg: number;
  /** Multiplicador de sensibilidad. */
  sensitivity: number;
  /** 0 = sin suavizado, 1 = suavisimo (y con retraso). */
  smoothing: number;
  /** Invertir el sentido del giro. */
  invert: boolean;
  /** Acelerar solo, sin mantener el boton. */
  autoThrottle: boolean;
}

export const DEFAULT_STEERING_SETTINGS: SteeringSettings = {
  maxAngleDeg: 45,
  deadzoneDeg: 3,
  sensitivity: 1,
  smoothing: 0.35,
  invert: false,
  autoThrottle: false,
};

/**
 * Convierte un angulo de giro del telefono (en grados, ya relativo al centro
 * calibrado) en un valor de volante entre -1 y 1.
 *
 * Esta funcion vive en `shared` para poder probarla con tests sin navegador:
 * es la pieza mas facil de equivocar de todo el mando.
 */
export function angleToSteer(angleDeg: number, settings: SteeringSettings): number {
  const { maxAngleDeg, deadzoneDeg, sensitivity, invert } = settings;
  const sign = invert ? -1 : 1;
  const a = angleDeg * sign;
  const magnitude = Math.abs(a);

  if (magnitude <= deadzoneDeg) return 0;

  // Reescalamos para que justo al salir de la zona muerta el volante valga 0,
  // y no de un salto. Sin esto, el kart pega un volantazo al minimo temblor.
  const usable = Math.max(maxAngleDeg - deadzoneDeg, 1);
  const normalised = Math.min((magnitude - deadzoneDeg) / usable, 1);
  const value = Math.sign(a) * normalised * sensitivity;

  return value > 1 ? 1 : value < -1 ? -1 : value;
}
