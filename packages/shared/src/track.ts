/**
 * Geometria de pista basada en spline.
 *
 * Una pista se define solo con una lista de puntos de control. De esa curva
 * sacamos todo lo demas: la malla de la carretera, los checkpoints, el progreso
 * de carrera, la deteccion de fuera de pista, los puntos de respawn, la linea
 * que siguen los bots y el minimapa.
 *
 * Esto vive en el paquete compartido porque cliente y servidor TIENEN que
 * calcular exactamente la misma pista; si no, el servidor diria que te has
 * salido mientras tu pantalla te dibuja en el asfalto.
 */

import { catmullRom, normalize, type Vec3, clamp, TAU } from './math.js';

export type TrackId =
  | 'candy-kingdom'
  | 'paraiso-caribeno'
  | 'ciudad-neon'
  | 'reino-helado'
  | 'volcan-rush'
  | 'ruta-galaxia';

/** Donde se coloca algo sobre la pista. */
export interface TrackPlacement {
  /** Posicion a lo largo de la vuelta, 0..1. */
  t: number;
  /** Desplazamiento lateral, -1 = borde izquierdo, 0 = centro, +1 = borde derecho. */
  lateral: number;
}

export interface TrackAmbience {
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  /** Densidad de niebla exponencial. 0 = sin niebla. */
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  groundColor: string;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  subtitle: string;
  /** Ancho total de la calzada en metros. */
  roadWidth: number;
  /** Cuantos checkpoints ordenados tiene la vuelta (el 0 es la meta). */
  checkpointCount: number;
  defaultLaps: number;
  /**
   * Agarre de la superficie, 1 = asfalto normal.
   * El reino helado baja de 1 y por eso resbala.
   */
  surfaceGrip: number;
  /** Multiplicador de velocidad maxima al pisar fuera de la pista. */
  offRoadSpeedFactor: number;
  controlPoints: Vec3[];
  boostPads: TrackPlacement[];
  itemBoxes: TrackPlacement[];
  /**
   * Rampas de despegue. Al pisarlas, el kart sale volando y despliega el
   * planeador, como en los kart modernos. El tramo de vuelo dura hasta que
   * vuelve a tocar el asfalto.
   */
  glidePads: TrackPlacement[];
  ambience: TrackAmbience;
}

/** Un punto muestreado de la linea central, con su marco de referencia. */
export interface TrackSample {
  /** Centro de la calzada. */
  position: Vec3;
  /** Direccion de avance, normalizada. */
  tangent: Vec3;
  /** Vector que apunta al borde derecho, normalizado, horizontal. */
  right: Vec3;
  /** Distancia acumulada desde el inicio de la vuelta. */
  distance: number;
  /** Rumbo en radianes (rotacion sobre Y) para orientar el kart. */
  yaw: number;
  /** Curvatura aproximada. Los bots la usan para frenar antes de la curva. */
  curvature: number;
}

/** Resultado de preguntar "donde estoy respecto a la pista". */
export interface TrackProjection {
  /** Distancia a lo largo de la linea central, 0..length. */
  distance: number;
  /** Desplazamiento lateral en metros. Negativo = izquierda. */
  lateral: number;
  /** Altura del asfalto en ese punto. */
  surfaceY: number;
  /** Rumbo de la pista ahi. */
  yaw: number;
  curvature: number;
  /** true si el kart esta fuera de la calzada. */
  offRoad: boolean;
  /** Indice de la muestra mas cercana, util como pista para la siguiente consulta. */
  sampleIndex: number;
}

const UP: Vec3 = { x: 0, y: 1, z: 0 };

export class TrackGeometry {
  readonly def: TrackDefinition;
  readonly samples: TrackSample[];
  readonly length: number;
  readonly halfWidth: number;
  /** Distancias a lo largo de la vuelta donde esta cada checkpoint. */
  readonly checkpointDistances: number[];

  constructor(def: TrackDefinition, samplesPerSegment = 16) {
    this.def = def;
    this.halfWidth = def.roadWidth / 2;
    this.samples = buildSamples(def.controlPoints, samplesPerSegment);
    const last = this.samples[this.samples.length - 1]!;
    // El cierre del bucle: distancia del ultimo punto al primero.
    this.length = last.distance + distXZ(last.position, this.samples[0]!.position);
    this.checkpointDistances = Array.from(
      { length: def.checkpointCount },
      (_, i) => (i / def.checkpointCount) * this.length,
    );
  }

  /** Envuelve una distancia al rango [0, length). */
  wrap(distance: number): number {
    const d = distance % this.length;
    return d < 0 ? d + this.length : d;
  }

  /** Muestra interpolada a una distancia dada de la linea central. */
  sampleAtDistance(distance: number): TrackSample {
    const d = this.wrap(distance);
    const n = this.samples.length;
    // Busqueda binaria del tramo que contiene d.
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid]!.distance <= d) lo = mid;
      else hi = mid - 1;
    }
    const a = this.samples[lo]!;
    const b = this.samples[(lo + 1) % n]!;
    const segLen = (b.distance > a.distance ? b.distance : this.length) - a.distance;
    const t = segLen > 1e-6 ? clamp((d - a.distance) / segLen, 0, 1) : 0;
    return blendSamples(a, b, t, d);
  }

  /** Igual que sampleAtDistance pero con t en 0..1 de la vuelta. */
  sampleAtT(t: number): TrackSample {
    return this.sampleAtDistance(t * this.length);
  }

  /** Punto del mundo a una distancia y un desplazamiento lateral en metros. */
  pointAt(distance: number, lateralMeters: number): Vec3 {
    const s = this.sampleAtDistance(distance);
    return {
      x: s.position.x + s.right.x * lateralMeters,
      y: s.position.y + s.right.y * lateralMeters,
      z: s.position.z + s.right.z * lateralMeters,
    };
  }

  /** Punto del mundo para un TrackPlacement (lateral normalizado -1..1). */
  placementPoint(p: TrackPlacement): Vec3 {
    return this.pointAt(p.t * this.length, p.lateral * this.halfWidth * 0.8);
  }

  /**
   * Proyecta una posicion del mundo sobre la pista.
   *
   * `hintIndex` acelera muchisimo la consulta durante la carrera: en vez de
   * recorrer las ~1500 muestras, mira solo alrededor de donde estabas el frame
   * anterior. Sin pista hace un barrido completo.
   */
  project(x: number, z: number, hintIndex = -1): TrackProjection {
    const n = this.samples.length;
    let bestIndex = 0;
    let bestDistSq = Infinity;

    if (hintIndex >= 0) {
      const window = 24;
      for (let k = -window; k <= window; k++) {
        const i = (((hintIndex + k) % n) + n) % n;
        const p = this.samples[i]!.position;
        const dx = p.x - x;
        const dz = p.z - z;
        const dsq = dx * dx + dz * dz;
        if (dsq < bestDistSq) {
          bestDistSq = dsq;
          bestIndex = i;
        }
      }
      // Si lo mejor cae justo en el borde de la ventana puede que nos hayamos
      // teletransportado (respawn); repetimos con barrido completo.
      const offset = Math.abs((((bestIndex - hintIndex + n) % n) + n / 2) % n - n / 2);
      if (offset >= window - 1) {
        bestDistSq = Infinity;
      }
    }

    if (bestDistSq === Infinity) {
      for (let i = 0; i < n; i++) {
        const p = this.samples[i]!.position;
        const dx = p.x - x;
        const dz = p.z - z;
        const dsq = dx * dx + dz * dz;
        if (dsq < bestDistSq) {
          bestDistSq = dsq;
          bestIndex = i;
        }
      }
    }

    // Refinamos proyectando sobre los dos tramos vecinos.
    const prev = this.samples[(bestIndex - 1 + n) % n]!;
    const cur = this.samples[bestIndex]!;
    const next = this.samples[(bestIndex + 1) % n]!;
    const a = projectOnSegment(prev, cur, x, z, this.length);
    const b = projectOnSegment(cur, next, x, z, this.length);
    const chosen = a.distSq <= b.distSq ? a : b;

    const sample = this.sampleAtDistance(chosen.distance);
    const lateral =
      (x - sample.position.x) * sample.right.x + (z - sample.position.z) * sample.right.z;

    return {
      distance: this.wrap(chosen.distance),
      lateral,
      surfaceY: sample.position.y,
      yaw: sample.yaw,
      curvature: sample.curvature,
      offRoad: Math.abs(lateral) > this.halfWidth,
      sampleIndex: bestIndex,
    };
  }

  /**
   * Parrilla de salida: filas de dos karts detras de la meta.
   * El primer puesto arranca mas cerca de la linea.
   */
  startGrid(slots: number): { position: Vec3; yaw: number }[] {
    const grid: { position: Vec3; yaw: number }[] = [];
    const rowGap = 7;
    const sideGap = this.halfWidth * 0.42;
    for (let i = 0; i < slots; i++) {
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      // Hacia atras desde la meta, dejando un hueco inicial.
      const distance = this.wrap(-(8 + row * rowGap));
      const sample = this.sampleAtDistance(distance);
      grid.push({
        position: {
          x: sample.position.x + sample.right.x * side * sideGap,
          y: sample.position.y,
          z: sample.position.z + sample.right.z * side * sideGap,
        },
        yaw: sample.yaw,
      });
    }
    return grid;
  }

  /** Distancia mas corta entre dos puntos del circuito teniendo en cuenta el cierre. */
  signedDistanceDelta(from: number, to: number): number {
    let d = (to - from) % this.length;
    if (d > this.length / 2) d -= this.length;
    if (d < -this.length / 2) d += this.length;
    return d;
  }
}

function distXZ(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

function projectOnSegment(
  a: TrackSample,
  b: TrackSample,
  x: number,
  z: number,
  totalLength: number,
): { distance: number; distSq: number } {
  const ax = a.position.x;
  const az = a.position.z;
  const dx = b.position.x - ax;
  const dz = b.position.z - az;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 1e-9 ? clamp(((x - ax) * dx + (z - az) * dz) / lenSq, 0, 1) : 0;
  const px = ax + dx * t;
  const pz = az + dz * t;
  const ddx = px - x;
  const ddz = pz - z;
  let segLen = b.distance - a.distance;
  if (segLen < 0) segLen += totalLength;
  return { distance: a.distance + segLen * t, distSq: ddx * ddx + ddz * ddz };
}

function blendSamples(a: TrackSample, b: TrackSample, t: number, distance: number): TrackSample {
  const mix = (p: Vec3, q: Vec3): Vec3 => ({
    x: p.x + (q.x - p.x) * t,
    y: p.y + (q.y - p.y) * t,
    z: p.z + (q.z - p.z) * t,
  });
  // El rumbo se interpola por el camino corto para no girar 350 grados.
  let dy = b.yaw - a.yaw;
  while (dy > Math.PI) dy -= TAU;
  while (dy < -Math.PI) dy += TAU;
  return {
    position: mix(a.position, b.position),
    tangent: normalize(mix(a.tangent, b.tangent)),
    right: normalize(mix(a.right, b.right)),
    distance,
    yaw: a.yaw + dy * t,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
  };
}

/** Muestrea la curva cerrada de Catmull-Rom y precalcula el marco de cada punto. */
function buildSamples(controlPoints: Vec3[], perSegment: number): TrackSample[] {
  const cp = controlPoints;
  const n = cp.length;
  if (n < 4) {
    throw new Error('Una pista necesita al menos 4 puntos de control');
  }

  const positions: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = cp[(i - 1 + n) % n]!;
    const p1 = cp[i]!;
    const p2 = cp[(i + 1) % n]!;
    const p3 = cp[(i + 2) % n]!;
    for (let s = 0; s < perSegment; s++) {
      positions.push(catmullRom(p0, p1, p2, p3, s / perSegment));
    }
  }

  const count = positions.length;
  const samples: TrackSample[] = [];
  let acc = 0;

  for (let i = 0; i < count; i++) {
    const pos = positions[i]!;
    const prev = positions[(i - 1 + count) % count]!;
    const next = positions[(i + 1) % count]!;

    const tangent = normalize({ x: next.x - prev.x, y: next.y - prev.y, z: next.z - prev.z });
    // right = up x tangent
    const right = normalize({
      x: UP.y * tangent.z - UP.z * tangent.y,
      y: UP.z * tangent.x - UP.x * tangent.z,
      z: UP.x * tangent.y - UP.y * tangent.x,
    });
    const yaw = Math.atan2(tangent.x, tangent.z);

    // Curvatura: cuanto cambia el rumbo por metro en este punto.
    const tPrev = normalize({ x: pos.x - prev.x, y: 0, z: pos.z - prev.z });
    const tNext = normalize({ x: next.x - pos.x, y: 0, z: next.z - pos.z });
    let dAng = Math.atan2(tNext.x, tNext.z) - Math.atan2(tPrev.x, tPrev.z);
    while (dAng > Math.PI) dAng -= TAU;
    while (dAng < -Math.PI) dAng += TAU;
    const segDist = distXZ(prev, next) * 0.5 + 1e-6;
    const curvature = dAng / segDist;

    samples.push({ position: pos, tangent, right, distance: acc, yaw, curvature });
    acc += distXZ(pos, next);
  }

  return samples;
}

/** Cache para no reconstruir la geometria de una pista en cada carrera. */
const geometryCache = new Map<TrackId, TrackGeometry>();

export function getTrackGeometry(def: TrackDefinition): TrackGeometry {
  let geo = geometryCache.get(def.id);
  if (!geo) {
    geo = new TrackGeometry(def);
    geometryCache.set(def.id, geo);
  }
  return geo;
}
