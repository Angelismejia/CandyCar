/**
 * Pilotos controlados por la maquina.
 *
 * Un bot NO hace trampas moviendose por su cuenta: produce el mismo
 * `InputState` que produciria un humano (volante, acelerador, freno, derrape) y
 * pasa por exactamente la misma fisica. Si un bot va rapido es porque conduce
 * bien, no porque tenga otras reglas.
 *
 * La tecnica es "mirar hacia adelante": el bot apunta a un punto del trazado
 * mas adelante de donde esta; cuanto mas rapido va, mas lejos mira. Eso solo ya
 * produce una conduccion sorprendentemente natural.
 */

import {
  clamp,
  normalizeAngle,
  seededRandom,
  type Difficulty,
  type InputState,
  type TrackGeometry,
  type VehicleState,
} from '@candy-car/shared';
import type { VehicleSim } from './vehicle.js';

interface DifficultyProfile {
  /** Fraccion de la velocidad posible en curva que se atreve a llevar. */
  cornerConfidence: number;
  /** Suavidad del volante: mas alto = mas preciso. */
  steerPrecision: number;
  /** Probabilidad de derrapar cuando conviene. */
  driftSkill: number;
  /** Magnitud del error aleatorio que comete. */
  sloppiness: number;
  /** Multiplicador del acelerador en recta. */
  throttleCap: number;
}

const PROFILES: Record<Difficulty, DifficultyProfile> = {
  facil: { cornerConfidence: 0.74, steerPrecision: 1.5, driftSkill: 0.2, sloppiness: 0.22, throttleCap: 0.82 },
  normal: { cornerConfidence: 0.86, steerPrecision: 2.2, driftSkill: 0.55, sloppiness: 0.12, throttleCap: 0.92 },
  dificil: { cornerConfidence: 0.95, steerPrecision: 3, driftSkill: 0.8, sloppiness: 0.06, throttleCap: 0.98 },
  experto: { cornerConfidence: 1.02, steerPrecision: 3.8, driftSkill: 0.95, sloppiness: 0.02, throttleCap: 1 },
};

export interface BotBrain {
  difficulty: Difficulty;
  /** Desplazamiento lateral preferido, en fraccion del semiancho. Da variedad. */
  linePreference: number;
  /** Ruido suave para que no conduzcan todos como clones. */
  noisePhase: number;
  random: () => number;
  input: InputState;
}

export function createBotBrain(seed: number, difficulty: Difficulty): BotBrain {
  const random = seededRandom(seed);
  return {
    difficulty,
    linePreference: (random() - 0.5) * 0.9,
    noisePhase: random() * Math.PI * 2,
    random,
    input: {
      steer: 0,
      throttle: 0,
      brake: 0,
      drift: false,
      item: false,
      nitro: false,
      respawn: false,
      // La habilidad de los bots la decide `race`, no este cerebro.
      habilidad: false,
    },
  };
}

/** Karts rivales que el bot debe intentar no embestir. */
export interface BotNeighbour {
  state: VehicleState;
  distanceAlong: number;
  lateral: number;
}

export interface BotContext {
  track: TrackGeometry;
  /** Velocidad punta del kart de este bot, m/s. */
  maxSpeed: number;
  neighbours: BotNeighbour[];
  hazards?: { distance: number; lateral: number; radius: number }[];
  /** Tiempo total transcurrido, para el ruido suave. */
  time: number;
  dt: number;
}

/**
 * Calcula las entradas del bot para este paso.
 * Reutiliza el objeto `brain.input` para no generar basura cada frame.
 */
export function driveBot(sim: VehicleSim, brain: BotBrain, ctx: BotContext): InputState {
  const { track, maxSpeed, neighbours, time, dt } = ctx;
  const profile = PROFILES[brain.difficulty];
  const st = sim.state;
  const input = brain.input;
  const speed = Math.max(st.speed, 0);
  const here = sim.projection.distance;

  // --- A donde miro ------------------------------------------------------
  // Entre 12 y 46 metros por delante segun la velocidad.
  const lookahead = 12 + clamp(speed / maxSpeed, 0, 1) * 34;
  const target = track.sampleAtDistance(here + lookahead);

  // --- Que linea quiero llevar -------------------------------------------
  // En curva nos arrimamos al interior; en recta mantenemos la preferencia.
  const curveAhead = track.sampleAtDistance(here + lookahead * 0.6).curvature;
  const apexPull = clamp(-curveAhead * 90, -0.75, 0.75);
  const noise = Math.sin(time * 0.7 + brain.noisePhase) * profile.sloppiness * 0.5;
  let desiredLateral = (apexPull + brain.linePreference * 0.5 + noise) * track.halfWidth * 0.72;

  // --- Esquivar a los de delante ------------------------------------------
  for (const other of neighbours) {
    const gap = track.signedDistanceDelta(here, other.distanceAlong);
    // Solo nos importa quien esta delante y cerca.
    if (gap < 1 || gap > 22) continue;
    const sideGap = other.lateral - sim.projection.lateral;
    if (Math.abs(sideGap) < 4.5) {
      // Apartarse hacia el lado con mas hueco.
      const escape = sideGap >= 0 ? -1 : 1;
      desiredLateral += escape * track.halfWidth * 0.55 * (1 - gap / 22);
    }
  }
  desiredLateral = clamp(desiredLateral, -track.halfWidth * 0.86, track.halfWidth * 0.86);

  // --- Esquivar peligros con tiempo para reaccionar ----------------------
  for (const hazard of ctx.hazards ?? []) {
    const gap = track.signedDistanceDelta(here, hazard.distance);
    if (gap < 0 || gap > Math.max(34, speed * 1.8)) continue;
    if (Math.abs(hazard.lateral - sim.projection.lateral) > hazard.radius + 2.8) continue;
    const escape = hazard.lateral >= sim.projection.lateral ? -1 : 1;
    const urgency = 1 - gap / Math.max(34, speed * 1.8);
    desiredLateral += escape * track.halfWidth * 0.9 * urgency;
  }
  desiredLateral = clamp(desiredLateral, -track.halfWidth * 0.86, track.halfWidth * 0.86);

  // --- Volante -----------------------------------------------------------
  // Punto objetivo = linea central adelantada, corrida a la linea deseada.
  const aimX = target.position.x + target.right.x * desiredLateral;
  const aimZ = target.position.z + target.right.z * desiredLateral;
  const toAimYaw = Math.atan2(aimX - st.position.x, aimZ - st.position.z);
  const yawError = normalizeAngle(toAimYaw - st.yaw);
  // Signo negativo por la misma razon que en `vehicle.ts`: un `steer` positivo
  // (derecha) hace que el rumbo DISMINUYA. Si el objetivo esta a un rumbo
  // mayor que el actual, hay que girar a la izquierda, o sea steer negativo.
  input.steer = clamp(-yawError * profile.steerPrecision, -1, 1);

  // --- Acelerador y freno --------------------------------------------------
  // Velocidad maxima fisicamente razonable para la curva que viene:
  // v = sqrt(a_lateral / curvatura). Con a_lateral arcade de ~34 m/s^2.
  const worstCurve = Math.max(
    Math.abs(track.sampleAtDistance(here + 18).curvature),
    Math.abs(track.sampleAtDistance(here + 36).curvature),
    Math.abs(track.sampleAtDistance(here + 60).curvature),
  );
  const cornerSpeed =
    worstCurve > 1e-4 ? Math.sqrt(34 / worstCurve) * profile.cornerConfidence : maxSpeed;
  const targetSpeed = Math.min(maxSpeed * profile.throttleCap, cornerSpeed);

  if (speed > targetSpeed * 1.07) {
    input.throttle = 0;
    input.brake = clamp((speed - targetSpeed) / 12, 0.25, 1);
  } else {
    input.throttle = profile.throttleCap;
    input.brake = 0;
  }

  // Fuera de pista: prioridad absoluta a volver al asfalto.
  if (st.offRoad) {
    input.throttle = Math.min(input.throttle, 0.6);
    input.brake = 0;
  }

  // --- Derrape -------------------------------------------------------------
  // Derrapar compensa en curvas cerradas y rapidas.
  const wantsDrift =
    Math.abs(input.steer) > 0.55 && speed > maxSpeed * 0.45 && worstCurve > 0.006;
  input.drift = wantsDrift && brain.random() < profile.driftSkill * 0.5 + 0.5 ? wantsDrift : false;

  // --- Nitro y objetos ------------------------------------------------------
  // Guardan el nitro para las rectas, donde de verdad gana tiempo.
  input.nitro = st.nitro > 0.55 && worstCurve < 0.004 && speed > maxSpeed * 0.6;
  input.item = brain.random() < 0.6 * dt * 60 * 0.05;
  input.respawn = false;

  return input;
}
