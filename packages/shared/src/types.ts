import type { Vec3 } from './math.js';

export type Difficulty = 'facil' | 'normal' | 'dificil' | 'experto';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  facil: 'Fácil',
  normal: 'Normal',
  dificil: 'Difícil',
  experto: 'Experto',
};

export type GameMode =
  | 'carrera-rapida'
  | 'campeonato'
  | 'contrarreloj'
  | 'multijugador'
  | 'fiesta'
  | 'libre'
  | 'entrenamiento';

/** Lo que el jugador quiere hacer en este instante. Es lo unico que viaja por la red. */
export interface InputState {
  /** -1 izquierda, +1 derecha. */
  steer: number;
  /** 0..1 */
  throttle: number;
  /** 0..1 */
  brake: number;
  drift: boolean;
  item: boolean;
  nitro: boolean;
  respawn: boolean;
  /** Habilidad especial del piloto. */
  habilidad: boolean;
}

export const NEUTRAL_INPUT: InputState = {
  steer: 0,
  throttle: 0,
  brake: 0,
  drift: false,
  item: false,
  nitro: false,
  respawn: false,
  habilidad: false,
};

/** Una entrada numerada: el numero de secuencia es lo que permite reconciliar con el servidor. */
export interface InputCommand {
  seq: number;
  /** Tiempo del cliente en ms, para medir latencia. */
  t: number;
  input: InputState;
}

/** Estado completo de un kart. El servidor es dueno de esto en multijugador. */
export interface VehicleState {
  position: Vec3;
  /** Rotacion sobre el eje Y, en radianes. */
  yaw: number;
  /** Inclinacion visual al derrapar, en radianes. No afecta la fisica. */
  roll: number;
  /** Morro arriba/abajo al saltar, en radianes. */
  pitch: number;
  /** Velocidad en el mundo, m/s. */
  velocity: Vec3;
  /** Velocidad hacia adelante, m/s. Negativa si va marcha atras. */
  speed: number;
  /** Angulo actual de las ruedas delanteras, radianes. */
  steerAngle: number;
  /** Giro de las ruedas acumulado, para animarlas. */
  wheelSpin: number;
  airborne: boolean;
  offRoad: boolean;
  drifting: boolean;
  /** 0..1 carga del mini-turbo acumulada derrapando. */
  driftCharge: number;
  /** Segundos que queda de impulso activo. */
  boostTime: number;
  /** 0..1 deposito de nitro. */
  nitro: number;
  /** Segundos de descontrol tras un golpe. */
  spinOutTime: number;
  /** Segundos que queda de escudo. Absorbe el próximo golpe. */
  shieldTime: number;
  /** Segundos con el agarre reducido (manchas de chocolate, hielo). */
  lowGripTime: number;
  /**
   * Segundos que queda de habilidad especial activa.
   *
   * Mientras corre, el kart no pierde agarre: cada piloto describe la suya
   * como un momento de dominio, y resbalar en mitad de tu propia habilidad
   * la convertiria en un castigo.
   */
  habilidadTime: number;
  /** Segundos hasta poder volver a usarla. */
  habilidadRecarga: number;
  /** Seconds of mint glaze covering the local driver's view. */
  screenSplatterTime: number;
  /** true mientras el kart vuela con el planeador desplegado. */
  gliding: boolean;
}

export interface RaceProgress {
  lap: number;
  /** Indice del proximo checkpoint que toca cruzar. */
  nextCheckpoint: number;
  /** Distancia recorrida a lo largo de la linea central, acumulando vueltas. */
  totalDistance: number;
  /** Posicion en carrera, 1 = primero. */
  position: number;
  finished: boolean;
  /** Tiempo total en ms cuando cruzo la meta. */
  finishTime: number | null;
  lapTimes: number[];
  bestLapTime: number | null;
  coins: number;
}

export function createRaceProgress(): RaceProgress {
  return {
    lap: 1,
    nextCheckpoint: 0,
    totalDistance: 0,
    position: 1,
    finished: false,
    finishTime: null,
    lapTimes: [],
    bestLapTime: null,
    coins: 0,
  };
}

export type RacerKind = 'humano' | 'bot';

export interface Racer {
  id: string;
  name: string;
  kind: RacerKind;
  characterId: string;
  /** Indice dentro de la paleta de colores del personaje. */
  kartColor: number;
  difficulty: Difficulty;
  vehicle: VehicleState;
  progress: RaceProgress;
}

export type RacePhase = 'espera' | 'cuenta-atras' | 'corriendo' | 'terminada';

export interface RaceResultRow {
  racerId: string;
  name: string;
  kind: RacerKind;
  characterId: string;
  position: number;
  totalTime: number | null;
  lapTimes: number[];
  bestLapTime: number | null;
  coins: number;
  championshipPoints: number;
}

/** Puntos de campeonato por posicion final, de 1o a 8o. */
export const CHAMPIONSHIP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export function championshipPointsFor(position: number): number {
  return CHAMPIONSHIP_POINTS[position - 1] ?? 0;
}
