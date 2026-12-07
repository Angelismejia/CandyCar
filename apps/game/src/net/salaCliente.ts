/**
 * Cliente de salas de multijugador.
 *
 * Igual que el enlace del teléfono, es un singleton: la conexión tiene que
 * sobrevivir al salto del lobby a la carrera y vuelta. Si viviera dentro de un
 * componente, cambiar de pantalla te echaría de la sala.
 */

import { io, type Socket } from 'socket.io-client';
import { marcarServidorVivo } from './despertarServidor.js';
import {
  SALA,
  SALA_SRV,
  type InputState,
  type JoinRoomResult,
  type RaceResultRow,
  type RoomSettings,
  type RoomState,
  type RoomSummary,
  type Snapshot,
} from '@candy-car/shared';

/** Datos con los que arranca una carrera, enviados por el servidor. */
export interface ArranqueCarrera {
  trackId: RoomSettings['trackId'];
  laps: number;
  difficulty: RoomSettings['difficulty'];
  corredores: {
    id: string;
    name: string;
    kind: 'humano' | 'bot';
    characterId: string;
    kartColor: number;
    esHumano: boolean;
  }[];
}

export interface EstadoSala {
  conectado: boolean;
  /** Estado de la sala en la que estamos, o null. */
  sala: RoomState | null;
  /** Nuestro id de corredor dentro de la sala. */
  miId: string | null;
  listado: RoomSummary[];
  error: string | null;
  /** Latencia medida de ida y vuelta. */
  pingMs: number | null;
}

type Oyente = (e: EstadoSala) => void;

const CLAVE_TOKEN = 'candycar.sala.token';

function urlDelServidor(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env;
  if (import.meta.env.DEV) return `${location.protocol}//${location.hostname}:8787`;
  return location.origin;
}

class SalaCliente {
  private socket: Socket | null = null;
  private oyentes = new Set<Oyente>();
  private alArrancar = new Set<(a: ArranqueCarrera) => void>();
  private alInstantanea = new Set<(s: Snapshot) => void>();
  private alResultados = new Set<(r: RaceResultRow[]) => void>();

  private estado: EstadoSala = {
    conectado: false,
    sala: null,
    miId: null,
    listado: [],
    error: null,
    pingMs: null,
  };

  /** Secuencia de entradas enviadas. */
  private seq = 0;
  private temporizadorPing: number | null = null;

  get snapshot(): EstadoSala {
    return this.estado;
  }

  subscribe(cb: Oyente): () => void {
    this.oyentes.add(cb);
    cb(this.estado);
    return () => this.oyentes.delete(cb);
  }

  onArranque(cb: (a: ArranqueCarrera) => void): () => void {
    this.alArrancar.add(cb);
    return () => this.alArrancar.delete(cb);
  }

  onInstantanea(cb: (s: Snapshot) => void): () => void {
    this.alInstantanea.add(cb);
    return () => this.alInstantanea.delete(cb);
  }

  onResultados(cb: (r: RaceResultRow[]) => void): () => void {
    this.alResultados.add(cb);
    return () => this.alResultados.delete(cb);
  }

  conectar(): void {
    if (this.socket) return;

    const socket = io(urlDelServidor(), {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 700,
      timeout: 8000,
    });
    this.socket = socket;

    socket.on('connect', () => {
      // El socket esta en pie: el servidor esta despierto y no hace falta
      // ir a preguntarle a `/health` en la siguiente pantalla.
      marcarServidorVivo();
      this.actualizar({ conectado: true, error: null });
      this.arrancarPing();
    });
    socket.on('disconnect', () => this.actualizar({ conectado: false }));
    socket.on('connect_error', (err: Error) =>
      this.actualizar({
        conectado: false,
        error:
          `No se puede contactar con el servidor (${err.message}). ` +
          'Comprueba que está arrancado con: npm run dev:server',
      }),
    );

    socket.on(SALA_SRV.estado, (sala: RoomState) => this.actualizar({ sala }));
    socket.on(SALA_SRV.listado, (listado: RoomSummary[]) => this.actualizar({ listado }));
    socket.on(SALA_SRV.empezando, (a: ArranqueCarrera) => {
      for (const cb of this.alArrancar) cb(a);
    });
    socket.on(SALA_SRV.instantanea, (s: Snapshot) => {
      for (const cb of this.alInstantanea) cb(s);
    });
    socket.on(SALA_SRV.resultados, (r: RaceResultRow[]) => {
      for (const cb of this.alResultados) cb(r);
    });
    socket.on(SALA_SRV.error, (e: { mensaje?: string }) =>
      this.actualizar({ error: e?.mensaje ?? 'Error del servidor.' }),
    );
    socket.on(SALA_SRV.pong, (p: { t?: number }) => {
      if (typeof p?.t === 'number') {
        const medido = Math.round(performance.now() - p.t);
        this.actualizar({ pingMs: medido });
        // Se lo devolvemos al servidor para que el resto de la sala lo vea.
        socket.emit(SALA.ping, { medido });
      }
    });
  }

  private arrancarPing(): void {
    if (this.temporizadorPing !== null) return;
    this.temporizadorPing = window.setInterval(() => {
      this.socket?.emit(SALA.ping, { t: performance.now() });
    }, 2000);
  }

  crear(
    datos: { name: string; characterId: string; kartColor: number; settings?: Partial<RoomSettings> },
  ): Promise<JoinRoomResult> {
    return this.pedir(SALA.crear, datos);
  }

  unirse(datos: {
    code: string;
    name: string;
    characterId: string;
    kartColor: number;
  }): Promise<JoinRoomResult> {
    const token = leerToken();
    return this.pedir(SALA.unirse, { ...datos, token });
  }

  async listar(): Promise<RoomSummary[]> {
    this.conectar();
    return new Promise((resolver) => {
      if (!this.socket) return resolver([]);
      this.socket.emit(SALA.listar, {}, (r: RoomSummary[]) => resolver(r ?? []));
      window.setTimeout(() => resolver(this.estado.listado), 2500);
    });
  }

  elegir(datos: { characterId?: string; kartColor?: number; name?: string }): void {
    this.socket?.emit(SALA.elegir, datos);
  }

  marcarListo(listo: boolean): void {
    this.socket?.emit(SALA.listo, { listo });
  }

  cambiarAjustes(settings: Partial<RoomSettings>): void {
    this.socket?.emit(SALA.ajustes, settings);
  }

  empezar(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolver) => {
      if (!this.socket) return resolver({ ok: false, error: 'Sin conexión.' });
      this.socket.emit(SALA.empezar, {}, (r: { ok: boolean; error?: string }) =>
        resolver(r ?? { ok: false }),
      );
    });
  }

  revancha(): void {
    this.socket?.emit(SALA.revancha);
  }

  salir(): void {
    this.socket?.emit(SALA.salir);
    this.actualizar({ sala: null, miId: null });
    try {
      localStorage.removeItem(CLAVE_TOKEN);
    } catch {
      /* ignorado */
    }
  }

  /** Envía la intención del jugador. Devuelve el número de secuencia usado. */
  enviarEntrada(input: InputState): number {
    this.seq += 1;
    this.socket?.emit(SALA.entrada, { seq: this.seq, input });
    return this.seq;
  }

  reiniciarSecuencia(): void {
    this.seq = 0;
  }

  private pedir(evento: string, datos: unknown): Promise<JoinRoomResult> {
    this.conectar();
    return new Promise((resolver) => {
      const socket = this.socket;
      if (!socket) return resolver({ ok: false, error: 'Sin conexión.' });

      const mandar = (): void => {
        socket.emit(evento, datos, (r: JoinRoomResult) => {
          if (r?.ok) {
            this.actualizar({ miId: r.racerId ?? null, error: null });
            if (r.token) guardarToken(r.token);
          } else {
            this.actualizar({ error: r?.error ?? 'No se pudo completar.' });
          }
          resolver(r ?? { ok: false });
        });
      };

      if (socket.connected) mandar();
      else socket.once('connect', mandar);
      window.setTimeout(() => resolver({ ok: false, error: 'El servidor no responde.' }), 9000);
    });
  }

  private actualizar(patch: Partial<EstadoSala>): void {
    this.estado = { ...this.estado, ...patch };
    for (const cb of this.oyentes) cb(this.estado);
  }
}

function leerToken(): string | null {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

function guardarToken(token: string): void {
  try {
    localStorage.setItem(CLAVE_TOKEN, token);
  } catch {
    /* ignorado */
  }
}

export const salaCliente = new SalaCliente();
