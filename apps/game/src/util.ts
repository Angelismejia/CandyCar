/** Utilidades de formato y progresion guardada en el navegador. */

import {
  PROGRESSION_SCHEMA_VERSION,
  PROGRESSION_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  type CharacterId,
  type Difficulty,
  type TrackId,
} from '@candy-car/shared';

/** Milisegundos a m:ss.mmm, el formato que espera cualquiera que vea un cronometro. */
export function formatTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--.---';
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = Math.floor(total % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Diferencia de tiempo con signo, para comparar con el record. */
export function formatDelta(ms: number): string {
  const sign = ms >= 0 ? '+' : '-';
  const abs = Math.abs(ms);
  const seconds = Math.floor(abs / 1000);
  const millis = Math.floor(abs % 1000);
  return `${sign}${seconds}.${String(millis).padStart(3, '0')}`;
}

export function ordinal(n: number): string {
  return `${n}º`;
}

// --- Progresion local -------------------------------------------------------

export interface TrackRecord {
  bestLapMs: number | null;
  bestRaceMs: number | null;
  wins: number;
  races: number;
}

export interface GhostPoint {
  tMs: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface LapGhost {
  lapMs: number;
  points: GhostPoint[];
}

const GHOSTS_STORAGE_KEY = 'candycar.ghosts.v1';

export function loadLapGhost(trackId: TrackId): LapGhost | null {
  try {
    const raw = localStorage.getItem(GHOSTS_STORAGE_KEY);
    if (!raw) return null;
    const ghosts = JSON.parse(raw) as Partial<Record<TrackId, LapGhost>>;
    const ghost = ghosts[trackId];
    if (!ghost || !Number.isFinite(ghost.lapMs) || !Array.isArray(ghost.points) || ghost.points.length < 2) return null;
    return ghost;
  } catch {
    return null;
  }
}

/** Guarda el fantasma solo cuando la vuelta supera el récord anterior. */
export function saveLapGhost(trackId: TrackId, ghost: LapGhost): boolean {
  if (!Number.isFinite(ghost.lapMs) || ghost.lapMs <= 0 || ghost.points.length < 2) return false;
  const anterior = loadLapGhost(trackId);
  if (anterior && anterior.lapMs <= ghost.lapMs) return false;
  try {
    const raw = localStorage.getItem(GHOSTS_STORAGE_KEY);
    const ghosts = raw ? JSON.parse(raw) as Partial<Record<TrackId, LapGhost>> : {};
    ghosts[trackId] = {
      lapMs: Math.round(ghost.lapMs),
      points: ghost.points.slice(0, 6000).map((point) => ({
        tMs: Math.round(point.tMs), x: Number(point.x.toFixed(3)), y: Number(point.y.toFixed(3)),
        z: Number(point.z.toFixed(3)), yaw: Number(point.yaw.toFixed(4)),
      })),
    };
    localStorage.setItem(GHOSTS_STORAGE_KEY, JSON.stringify(ghosts));
    return true;
  } catch {
    return false;
  }
}

export interface Progression {
  version: number;
  coins: number;
  trophies: number;
  racesFinished: number;
  wins: number;
  records: Partial<Record<TrackId, TrackRecord>>;
  /** Colores de kart desbloqueados por personaje (indices). */
  unlockedColors: Partial<Record<CharacterId, number[]>>;
}

function emptyProgression(): Progression {
  return {
    version: PROGRESSION_SCHEMA_VERSION,
    coins: 0,
    trophies: 0,
    racesFinished: 0,
    wins: 0,
    records: {},
    unlockedColors: {},
  };
}

/**
 * Lee la progresion guardada.
 * Todo va dentro de try/catch porque en modo incognito o con las cookies
 * bloqueadas el simple hecho de tocar localStorage puede lanzar excepcion.
 */
export function loadProgression(): Progression {
  try {
    const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) return emptyProgression();
    const parsed = JSON.parse(raw) as Progression;
    // Esquema versionado: si algun dia cambia el formato, aqui se migra.
    if (parsed.version !== PROGRESSION_SCHEMA_VERSION) return emptyProgression();
    return { ...emptyProgression(), ...parsed };
  } catch {
    return emptyProgression();
  }
}

export function saveProgression(p: Progression): void {
  try {
    localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento disponible: el juego sigue funcionando sin guardar */
  }
}

/** Registra el resultado de una carrera y devuelve la progresion actualizada. */
export function recordRace(
  trackId: TrackId,
  opts: { position: number; totalTimeMs: number | null; bestLapMs: number | null; coins: number },
): { progression: Progression; nuevoRecordVuelta: boolean; nuevoRecordCarrera: boolean } {
  const p = loadProgression();
  const prev = p.records[trackId] ?? { bestLapMs: null, bestRaceMs: null, wins: 0, races: 0 };

  let nuevoRecordVuelta = false;
  let nuevoRecordCarrera = false;

  if (opts.bestLapMs !== null && (prev.bestLapMs === null || opts.bestLapMs < prev.bestLapMs)) {
    prev.bestLapMs = opts.bestLapMs;
    nuevoRecordVuelta = true;
  }
  if (
    opts.totalTimeMs !== null &&
    (prev.bestRaceMs === null || opts.totalTimeMs < prev.bestRaceMs)
  ) {
    prev.bestRaceMs = opts.totalTimeMs;
    nuevoRecordCarrera = true;
  }
  prev.races += 1;
  if (opts.position === 1) prev.wins += 1;

  p.records[trackId] = prev;
  p.racesFinished += 1;
  p.coins += opts.coins;
  if (opts.position === 1) {
    p.wins += 1;
    p.trophies += 1;
  }

  saveProgression(p);
  return { progression: p, nuevoRecordVuelta, nuevoRecordCarrera };
}

// --- Ajustes ----------------------------------------------------------------

export interface Settings {
  playerName: string;
  character: CharacterId;
  kartColor: number;
  difficulty: Difficulty;
  laps: number;
  bots: number;
  trackId: TrackId;
  musicVolume: number;
  sfxVolume: number;
  youtubeMusic: boolean;
  reducedMotion: boolean;
  quality: 'bajo' | 'medio' | 'alto';
  /**
   * Foto de perfil del jugador como data URL, o null si usa la inicial.
   * Se guarda ya recortada y reducida (unos 20 KB); ver `ui/avatar.ts`.
   */
  avatar: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  playerName: 'Jugador',
  character: 'candy',
  kartColor: 0,
  difficulty: 'normal',
  laps: 3,
  bots: 7,
  trackId: 'candy-kingdom',
  musicVolume: 0.5,
  sfxVolume: 0.8,
  youtubeMusic: true,
  reducedMotion: false,
  quality: 'alto',
  avatar: null,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Guarda los ajustes. Devuelve false si el navegador no pudo guardarlos.
 *
 * Importa saberlo desde que hay foto de perfil: si el almacenamiento está
 * lleno, el jugador debe enterarse de que su foto no se ha guardado en vez de
 * descubrirlo al recargar.
 */
export function saveSettings(s: Settings): boolean {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
