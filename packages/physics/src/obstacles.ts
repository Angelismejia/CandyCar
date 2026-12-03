import type { TrackGeometry } from '@candy-car/shared';

export type TrackObstacleKind =
  | 'caramel'
  | 'marshmallow'
  | 'candy-cane'
  | 'cupcake'
  | 'lollipop'
  | 'ice-cream';

export interface TrackObstacle {
  id: number;
  kind: TrackObstacleKind;
  distance: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  phase: number;
}

const CANDY_KINGDOM_LAYOUT: [TrackObstacleKind, number, number][] = [
  ['caramel', 0.14, -7.2],
  ['marshmallow', 0.27, 7.2],
  ['candy-cane', 0.4, -7.2],
  ['cupcake', 0.53, 7.2],
  ['lollipop', 0.66, -7.2],
  ['caramel', 0.78, 7.2],
  ['marshmallow', 0.9, -7.2],
  ['cupcake', 0.97, 7.2],
];

/** Fixed, deterministic placements: server and clients build the same course. */
export function createTrackObstacles(track: TrackGeometry): TrackObstacle[] {
  if (track.def.id !== 'candy-kingdom') return [];
  return CANDY_KINGDOM_LAYOUT.map(([kind, t, lateral], index) => {
    const distance = t * track.length;
    const point = track.pointAt(distance, lateral);
    return {
      id: index + 1,
      kind,
      distance,
      lateral,
      x: point.x,
      y: point.y,
      z: point.z,
      radius: kind === 'caramel' ? 4.8 : 3.8,
      phase: index * 1.73,
    };
  });
}

export function obstacleIsActive(obstacle: TrackObstacle, time: number): boolean {
  if (obstacle.kind === 'caramel' || obstacle.kind === 'lollipop') return true;
  if (obstacle.kind === 'candy-cane') return Math.sin((time + obstacle.phase) * 1.1) > -0.55;
  const cycle = ((time + obstacle.phase) % 6 + 6) % 6;
  return cycle >= 2.2 && cycle <= 4.2;
}

export function obstacleIsWarning(obstacle: TrackObstacle, time: number): boolean {
  if (obstacle.kind === 'caramel') return false;
  if (obstacle.kind === 'lollipop') return Math.sin((time + obstacle.phase) * 2) > 0.75;
  if (obstacle.kind === 'candy-cane') return Math.sin((time + obstacle.phase) * 1.1) < -0.55;
  const cycle = ((time + obstacle.phase) % 6 + 6) % 6;
  return cycle > 1.35 && cycle < 2.2;
}
