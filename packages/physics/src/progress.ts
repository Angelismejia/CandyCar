/**
 * Progreso de carrera: checkpoints, vueltas, posiciones y plataformas de turbo.
 *
 * La validacion de checkpoints es SECUENCIAL a proposito. Si solo contaramos
 * cruces de la linea de meta, bastaria con dar marcha atras y volver a cruzarla
 * para sumar vueltas falsas. Aqui hay que pasar por el checkpoint 0, luego el 1,
 * luego el 2... y solo al volver al 0 cuenta la vuelta.
 */

import type { RaceProgress, TrackGeometry, TrackPlacement } from '@candy-car/shared';
import { applyBoost, respawnVehicle, type VehicleSim } from './vehicle.js';

/** Margen en metros por detras de un checkpoint en el que aun se acepta el cruce. */
const CHECKPOINT_TOLERANCE = 60;

/** Plataforma de turbo ya resuelta a coordenadas utiles. */
export interface ResolvedPad {
  distance: number;
  lateralMeters: number;
  x: number;
  z: number;
}

export function resolvePads(track: TrackGeometry, pads: TrackPlacement[]): ResolvedPad[] {
  return pads.map((p) => {
    const distance = p.t * track.length;
    const lateralMeters = p.lateral * track.halfWidth * 0.8;
    const point = track.pointAt(distance, lateralMeters);
    return { distance, lateralMeters, x: point.x, z: point.z };
  });
}

export interface ProgressUpdate {
  crossedCheckpoint: boolean;
  completedLap: boolean;
  finished: boolean;
  hitPad: boolean;
  wrongWay: boolean;
}

const NO_EVENTS: ProgressUpdate = {
  crossedCheckpoint: false,
  completedLap: false,
  finished: false,
  hitPad: false,
  wrongWay: false,
};

export interface ProgressContext {
  track: TrackGeometry;
  totalLaps: number;
  /** Tiempo de carrera en ms, para guardar tiempos de vuelta. */
  raceTimeMs: number;
  pads: ResolvedPad[];
}

/**
 * Actualiza el progreso de un kart tras un paso de fisica.
 * Devuelve que ha pasado para que quien llama lance sonidos y efectos.
 */
export function updateProgress(
  sim: VehicleSim,
  progress: RaceProgress,
  ctx: ProgressContext,
): ProgressUpdate {
  if (progress.finished) return NO_EVENTS;

  const { track, totalLaps, raceTimeMs, pads } = ctx;
  const curDistance = sim.projection.distance;
  const events: ProgressUpdate = { ...NO_EVENTS };

  // --- Checkpoints -------------------------------------------------------
  const cpCount = track.def.checkpointCount;
  const nextCpDistance = track.checkpointDistances[progress.nextCheckpoint]!;
  const delta = track.signedDistanceDelta(curDistance, nextCpDistance);

  // delta <= 0 significa que el checkpoint ya quedo detras: lo hemos cruzado.
  if (delta <= 0 && delta > -CHECKPOINT_TOLERANCE) {
    const wasLast = progress.nextCheckpoint === cpCount - 1;
    progress.nextCheckpoint = (progress.nextCheckpoint + 1) % cpCount;
    events.crossedCheckpoint = true;

    // Volver al checkpoint 0 = vuelta completa.
    if (wasLast) {
      const lapStart = progress.lapTimes.reduce((a, b) => a + b, 0);
      const lapTime = raceTimeMs - lapStart;
      progress.lapTimes.push(lapTime);
      if (progress.bestLapTime === null || lapTime < progress.bestLapTime) {
        progress.bestLapTime = lapTime;
      }
      events.completedLap = true;

      if (progress.lap >= totalLaps) {
        progress.finished = true;
        progress.finishTime = raceTimeMs;
        events.finished = true;
      } else {
        progress.lap += 1;
      }
    }
  }

  // --- Sentido de la marcha ----------------------------------------------
  // Comparamos hacia donde mira el kart con hacia donde va la pista.
  const trackYaw = sim.projection.yaw;
  const facing = Math.cos(sim.state.yaw - trackYaw);
  events.wrongWay = facing < -0.35 && sim.state.speed > 4;

  // --- Distancia total, que es lo que ordena las posiciones --------------
  progress.totalDistance = (progress.lap - 1) * track.length + curDistance;

  // --- Plataformas de turbo ----------------------------------------------
  for (const pad of pads) {
    const along = track.signedDistanceDelta(curDistance, pad.distance);
    if (Math.abs(along) < 3.5 && Math.abs(sim.projection.lateral - pad.lateralMeters) < 3.2) {
      if (!sim.state.airborne) {
        applyBoost(sim, 1.3);
        events.hitPad = true;
      }
      break;
    }
  }

  return events;
}

/** Ordena los karts y escribe su posicion de carrera (1 = primero). */
export function updatePositions(racers: { progress: RaceProgress }[]): void {
  const sorted = [...racers].sort((a, b) => {
    // Quien ha terminado va siempre delante, y entre ellos manda el tiempo.
    if (a.progress.finished && b.progress.finished) {
      return (a.progress.finishTime ?? 0) - (b.progress.finishTime ?? 0);
    }
    if (a.progress.finished) return -1;
    if (b.progress.finished) return 1;
    return b.progress.totalDistance - a.progress.totalDistance;
  });
  sorted.forEach((r, i) => {
    r.progress.position = i + 1;
  });
}

/**
 * Rescate automatico: si el kart lleva demasiado tiempo lejos de la pista o
 * parado fuera del asfalto, lo devolvemos al circuito en su ultimo checkpoint
 * valido. Sin esto, un jugador puede quedarse encallado y arruinar la carrera.
 */
export interface RescueState {
  offRoadTime: number;
  stuckTime: number;
}

export function createRescueState(): RescueState {
  return { offRoadTime: 0, stuckTime: 0 };
}

export function updateRescue(
  sim: VehicleSim,
  progress: RaceProgress,
  rescue: RescueState,
  track: TrackGeometry,
  dt: number,
  forced = false,
): boolean {
  const st = sim.state;

  if (st.offRoad) rescue.offRoadTime += dt;
  else rescue.offRoadTime = 0;

  // Atascado = casi parado fuera del asfalto, o empotrado contra la barrera.
  // Lo segundo importa tanto como lo primero: quedarse raspando un muro sin
  // poder salir es la forma mas rapida de que un jugador piense que el juego
  // no le responde.
  const contraElMuro = Math.abs(sim.projection.lateral) > track.halfWidth + 8;
  const casiParado = Math.abs(st.speed) < 1.5;
  if (casiParado && (st.offRoad || contraElMuro)) rescue.stuckTime += dt;
  else rescue.stuckTime = 0;

  const fellOff = st.position.y < sim.projection.surfaceY - 25;
  const needsRescue = forced || fellOff || rescue.offRoadTime > 5 || rescue.stuckTime > 1.6;

  if (!needsRescue) return false;

  // Volvemos al ultimo checkpoint superado, no al punto mas cercano:
  // asi nadie puede usar el rescate para atajar.
  const cpCount = track.def.checkpointCount;
  const lastCp = (progress.nextCheckpoint - 1 + cpCount) % cpCount;
  const cpDistance = track.checkpointDistances[lastCp]!;
  // Un poco por delante del checkpoint para no re-cruzarlo.
  respawnVehicle(sim, track, track.wrap(cpDistance + 6));
  rescue.offRoadTime = 0;
  rescue.stuckTime = 0;
  return true;
}
