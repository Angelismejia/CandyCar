/**
 * Los seis mundos de CANDY CAR.
 *
 * Cada circuito se describe con un perfil compacto en vez de una lista larga de
 * coordenadas: `radii` dice cuanto se aleja la pista del centro en cada paso
 * angular y `elevations` la altura en metros. Asi un circuito entero cabe en
 * dos lineas, sigue siendo deterministico (cliente y servidor generan lo mismo)
 * y es facil de ajustar a mano.
 */

import type { Vec3 } from '../math.js';
import type { TrackDefinition, TrackId, TrackPlacement } from '../track.js';

/**
 * Construye los puntos de control de un circuito cerrado.
 * Los valores de `radii` y `elevations` se reparten en una vuelta completa.
 */
function loopFromProfile(baseRadius: number, radii: number[], elevations: number[]): Vec3[] {
  const n = radii.length;
  return radii.map((factor, i) => {
    const angle = (i / n) * Math.PI * 2;
    const r = baseRadius * factor;
    return {
      x: Math.cos(angle) * r,
      y: elevations[i % elevations.length]!,
      z: Math.sin(angle) * r,
    };
  });
}

/** Reparte objetos a lo largo de la vuelta alternando el lado de la pista. */
function spread(count: number, from: number, to: number, laterals: number[]): TrackPlacement[] {
  return Array.from({ length: count }, (_, i) => ({
    t: from + ((to - from) * i) / count,
    lateral: laterals[i % laterals.length]!,
  }));
}

/** Fila de tres cajas de objeto cruzando la pista, como en los kart clasicos. */
function itemRow(t: number): TrackPlacement[] {
  return [
    { t, lateral: -0.55 },
    { t, lateral: 0 },
    { t, lateral: 0.55 },
  ];
}

export const CANDY_KINGDOM: TrackDefinition = {
  id: 'candy-kingdom',
  name: 'Reino de Caramelo',
  subtitle: 'Piruletas gigantes, ríos de fresa y colinas de chocolate',
  roadWidth: 30,
  checkpointCount: 12,
  defaultLaps: 3,
  surfaceGrip: 1,
  offRoadSpeedFactor: 0.65,
  controlPoints: loopFromProfile(
    230,
    [1, 1.08, 0.95, 0.72, 0.78, 1.0, 1.15, 1.1, 0.92, 0.7, 0.75, 0.98, 1.12, 1.05, 0.88, 0.95],
    [0, 2, 6, 10, 12, 9, 4, 0, -3, -5, -2, 3, 7, 6, 3, 1],
  ),
  boostPads: spread(6, 0.05, 0.95, [0, -0.4, 0.4]),
  itemBoxes: [...itemRow(0.12), ...itemRow(0.38), ...itemRow(0.63), ...itemRow(0.86)],
  glidePads: [{ t: 0.28, lateral: 0 }, { t: 0.72, lateral: 0 }],
  ambience: {
    skyTop: '#ff9fd6',
    skyBottom: '#ffe8f6',
    fogColor: '#ffd3ec',
    fogDensity: 0.0016,
    sunColor: '#fff3d6',
    sunIntensity: 1.5,
    ambientColor: '#ffd9ef',
    ambientIntensity: 0.85,
    groundColor: '#c989a8',
  },
};

export const PARAISO_CARIBENO: TrackDefinition = {
  id: 'paraiso-caribeno',
  name: 'Bahía Coco-Chispa',
  subtitle: 'Palmeras de coco, arena de azúcar y olas de piña',
  roadWidth: 30,
  checkpointCount: 12,
  defaultLaps: 3,
  surfaceGrip: 0.97,
  offRoadSpeedFactor: 0.62,
  controlPoints: loopFromProfile(
    260,
    [1, 1.12, 1.18, 1.0, 0.8, 0.68, 0.76, 0.95, 1.14, 1.2, 1.05, 0.85, 0.7, 0.78, 0.92, 0.98],
    [0, 1, 4, 9, 14, 16, 12, 6, 2, 0, -1, 0, 3, 6, 4, 1],
  ),
  boostPads: spread(5, 0.08, 0.9, [0.35, -0.35, 0]),
  itemBoxes: [...itemRow(0.1), ...itemRow(0.33), ...itemRow(0.56), ...itemRow(0.8)],
  glidePads: [{ t: 0.21, lateral: 0 }, { t: 0.63, lateral: 0 }],
  ambience: {
    skyTop: '#2a7fd4',
    skyBottom: '#ffd9a0',
    fogColor: '#ffd9b0',
    fogDensity: 0.0011,
    sunColor: '#fff0c8',
    sunIntensity: 1.7,
    ambientColor: '#bfe6ff',
    ambientIntensity: 0.8,
    groundColor: '#d9b879',
  },
};

export const CIUDAD_NEON: TrackDefinition = {
  id: 'ciudad-neon',
  name: 'Ciudad Chicle Neón',
  subtitle: 'Rascacielos de gomita, luces de caramelo ácido y curvas cerradas',
  roadWidth: 27,
  checkpointCount: 14,
  defaultLaps: 3,
  surfaceGrip: 1.05,
  offRoadSpeedFactor: 0.62,
  controlPoints: loopFromProfile(
    215,
    [1, 0.98, 0.72, 0.66, 0.9, 1.1, 1.14, 0.85, 0.62, 0.68, 0.94, 1.12, 1.08, 0.9, 0.74, 0.92],
    [0, 0, 3, 8, 12, 14, 10, 5, 2, 0, 0, 4, 8, 7, 3, 1],
  ),
  boostPads: spread(7, 0.04, 0.96, [0, 0.45, -0.45]),
  itemBoxes: [...itemRow(0.15), ...itemRow(0.4), ...itemRow(0.65), ...itemRow(0.9)],
  glidePads: [{ t: 0.34, lateral: 0 }, { t: 0.79, lateral: 0 }],
  ambience: {
    skyTop: '#0b0624',
    skyBottom: '#2a1156',
    fogColor: '#1a0b3a',
    fogDensity: 0.0024,
    sunColor: '#9ae6ff',
    sunIntensity: 0.9,
    ambientColor: '#7b5cff',
    ambientIntensity: 0.7,
    groundColor: '#17102f',
  },
};

export const REINO_HELADO: TrackDefinition = {
  id: 'reino-helado',
  name: 'Cumbres Sundae',
  subtitle: 'Picos de vainilla, conos crujientes y nieve de merengue',
  roadWidth: 32,
  checkpointCount: 12,
  defaultLaps: 3,
  // Menos agarre: aqui el kart patina de verdad.
  surfaceGrip: 0.78,
  offRoadSpeedFactor: 0.6,
  controlPoints: loopFromProfile(
    245,
    [1, 1.1, 1.04, 0.84, 0.72, 0.8, 1.0, 1.16, 1.08, 0.86, 0.7, 0.76, 0.96, 1.1, 1.0, 0.9],
    [0, 3, 8, 14, 18, 16, 10, 5, 1, -2, -4, 0, 5, 9, 7, 3],
  ),
  boostPads: spread(6, 0.06, 0.94, [0, -0.35, 0.35]),
  itemBoxes: [...itemRow(0.14), ...itemRow(0.42), ...itemRow(0.68), ...itemRow(0.88)],
  glidePads: [{ t: 0.26, lateral: 0 }, { t: 0.68, lateral: 0 }],
  ambience: {
    skyTop: '#9ec9ea',
    skyBottom: '#fff4e6',
    fogColor: '#ffeedd',
    fogDensity: 0.002,
    sunColor: '#fff6e2',
    sunIntensity: 1.3,
    ambientColor: '#ffe6cf',
    ambientIntensity: 0.95,
    groundColor: '#dce9f1',
  },
};

export const VOLCAN_RUSH: TrackDefinition = {
  id: 'volcan-rush',
  name: 'Volcán Choco-Lava',
  subtitle: 'Ríos tibios de chocolate, roca de cacao y rampas de caramelo',
  roadWidth: 28,
  checkpointCount: 13,
  defaultLaps: 3,
  surfaceGrip: 1.02,
  offRoadSpeedFactor: 0.6,
  controlPoints: loopFromProfile(
    225,
    [1, 0.94, 0.76, 0.7, 0.88, 1.12, 1.18, 0.96, 0.72, 0.66, 0.84, 1.06, 1.14, 0.98, 0.8, 0.9],
    [0, 4, 10, 18, 24, 20, 12, 6, 2, 6, 14, 20, 16, 9, 4, 1],
  ),
  boostPads: spread(7, 0.03, 0.97, [0, 0.4, -0.4]),
  itemBoxes: [...itemRow(0.11), ...itemRow(0.36), ...itemRow(0.61), ...itemRow(0.85)],
  glidePads: [{ t: 0.18, lateral: 0 }, { t: 0.52, lateral: 0 }, { t: 0.84, lateral: 0 }],
  ambience: {
    skyTop: '#3a1d0e',
    skyBottom: '#d2813c',
    fogColor: '#5a3119',
    fogDensity: 0.0026,
    sunColor: '#ffce8f',
    sunIntensity: 1.25,
    ambientColor: '#c47a44',
    ambientIntensity: 0.78,
    groundColor: '#4b3025',
  },
};

export const RUTA_GALAXIA: TrackDefinition = {
  id: 'ruta-galaxia',
  name: 'Vía Láctea de Confites',
  subtitle: 'Planetas de malvavisco, anillos de azúcar y lluvia de estrellas',
  roadWidth: 26,
  checkpointCount: 14,
  defaultLaps: 3,
  surfaceGrip: 0.9,
  // En el espacio salirse es caro: casi te paras.
  offRoadSpeedFactor: 0.6,
  controlPoints: loopFromProfile(
    250,
    [1, 1.14, 0.9, 0.68, 0.8, 1.08, 1.2, 0.94, 0.7, 0.74, 1.0, 1.16, 1.02, 0.82, 0.72, 0.94],
    [0, 8, 18, 28, 34, 28, 16, 6, 0, 8, 20, 30, 26, 14, 6, 2],
  ),
  boostPads: spread(8, 0.02, 0.98, [0, 0.4, -0.4]),
  itemBoxes: [...itemRow(0.13), ...itemRow(0.37), ...itemRow(0.62), ...itemRow(0.87)],
  glidePads: [{ t: 0.15, lateral: 0 }, { t: 0.45, lateral: 0 }, { t: 0.78, lateral: 0 }],
  ambience: {
    skyTop: '#05041a',
    skyBottom: '#1b1052',
    fogColor: '#0a0726',
    fogDensity: 0.0014,
    sunColor: '#c9b8ff',
    sunIntensity: 1.1,
    ambientColor: '#6f5cff',
    ambientIntensity: 0.65,
    groundColor: '#15102c',
  },
};

export const TRACKS: TrackDefinition[] = [
  CANDY_KINGDOM,
  PARAISO_CARIBENO,
  CIUDAD_NEON,
  REINO_HELADO,
  VOLCAN_RUSH,
  RUTA_GALAXIA,
];

export const TRACKS_BY_ID: Record<TrackId, TrackDefinition> = TRACKS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<TrackId, TrackDefinition>,
);

export function getTrack(id: TrackId): TrackDefinition {
  const track = TRACKS_BY_ID[id];
  if (!track) throw new Error(`Pista desconocida: ${id}`);
  return track;
}

/** Orden de los mundos en el campeonato completo. */
export const CHAMPIONSHIP_ORDER: TrackId[] = TRACKS.map((t) => t.id);
