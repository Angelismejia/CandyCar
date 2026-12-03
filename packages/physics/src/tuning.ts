/**
 * Traduce las estadisticas de un personaje (1..10) a valores fisicos reales.
 *
 * Tener esta traduccion en un solo sitio es lo que permite equilibrar el juego
 * tocando numeros aqui en vez de perseguir constantes por todo el codigo.
 */

import { degToRad, type CharacterStats } from '@candy-car/shared';

export interface VehicleTuning {
  /** Velocidad punta en m/s. */
  maxSpeed: number;
  /** Velocidad punta marcha atras, m/s. */
  maxReverseSpeed: number;
  /** Aceleracion al pisar a fondo, m/s^2. */
  acceleration: number;
  /** Frenada, m/s^2. */
  braking: number;
  /** Deceleracion al soltar el acelerador, m/s^2. */
  coastDrag: number;
  /** Velocidad angular maxima del kart, rad/s. */
  maxTurnRate: number;
  /** Angulo visual maximo de las ruedas delanteras, rad. */
  maxWheelAngle: number;
  /** Rapidez con la que las ruedas alcanzan el angulo pedido, rad/s. */
  wheelResponse: number;
  /** Cuanto se pega el kart al suelo lateralmente (1/s). Mas alto = menos derrape. */
  gripRate: number;
  /** Agarre lateral mientras derrapas: muy bajo a proposito. */
  driftGripRate: number;
  /** Multiplicador de giro mientras derrapas. */
  driftTurnBonus: number;
  /** Segundos de derrape para cargar el mini-turbo al maximo. */
  driftChargeTime: number;
  /** Velocidad extra que da un impulso, m/s. */
  boostSpeedBonus: number;
  /** Aceleracion extra mientras hay impulso, m/s^2. */
  boostAcceleration: number;
  /** Gravedad, m/s^2. */
  gravity: number;
  /** Masa relativa para las colisiones entre karts. */
  mass: number;
  /** Multiplicador del tiempo de descontrol tras un golpe. Menos = mas defensa. */
  spinOutFactor: number;
}

/**
 * Curva de respuesta de cada estadistica.
 * Un 5 es "normal"; los extremos notan la diferencia pero sin romper el equilibrio.
 */
function statCurve(stat: number): number {
  return (stat - 5) / 5; // -0.8 .. +1.0
}

export function tuningFromStats(stats: CharacterStats): VehicleTuning {
  const s = statCurve(stats.speed);
  const a = statCurve(stats.acceleration);
  const h = statCurve(stats.handling);
  const d = statCurve(stats.drift);
  const def = statCurve(stats.defense);

  return {
    maxSpeed: 46 + s * 9,
    maxReverseSpeed: 11,
    acceleration: 15 + a * 6,
    braking: 26 + a * 2,
    coastDrag: 6.5,
    maxTurnRate: 1.95 + h * 0.35,
    maxWheelAngle: degToRad(32 + stats.handling * 1.4),
    wheelResponse: 7 + h * 2,
    gripRate: 7.5 + h * 1.8,
    driftGripRate: 1.5 - d * 0.6,
    driftTurnBonus: 1.45 + d * 0.3,
    driftChargeTime: 1.5 - d * 0.35,
    boostSpeedBonus: 17 + s * 3,
    boostAcceleration: 34 + a * 6,
    gravity: 26,
    mass: 1 + def * 0.3,
    spinOutFactor: 1 - def * 0.35,
  };
}

/** Tuning de referencia, util en tests y en modo libre. */
export const DEFAULT_TUNING: VehicleTuning = tuningFromStats({
  speed: 5,
  acceleration: 5,
  handling: 5,
  drift: 5,
  defense: 5,
});
