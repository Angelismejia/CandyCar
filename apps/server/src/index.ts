/**
 * Servidor de CANDY CAR.
 *
 * Hoy hace una sola cosa, pero la hace entera: poner en contacto el PC con el
 * telefono que hace de volante. En el Hito 3 este mismo proceso albergara
 * ademas las salas de multijugador reutilizando `RaceSimulation`.
 *
 * Por que WebSocket y no una API REST normal:
 * una API REST es pregunta-respuesta; el cliente pregunta y el servidor
 * contesta. Aqui el telefono manda su volante 30 veces por segundo y el PC
 * tiene que recibirlo al instante, sin preguntar. Eso necesita una conexion
 * abierta en los dos sentidos, que es exactamente lo que da un WebSocket.
 * Con REST habria que preguntar "¿hay algo nuevo?" 30 veces por segundo, que
 * es lento y derrocha bateria y red.
 */

import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketServer } from 'socket.io';
import {
  GRACIA_DESCONEXION_S,
  JUEGO,
  MANDO,
  SALA,
  SALA_SRV,
  SERVIDOR,
  SNAPSHOT_INTERVAL_MS,
  type ControllerSlot,
  type ControllerTelemetry,
  type InputState,
} from '@candy-car/shared';

import { PairingRegistry } from './pairing.js';
import { RoomRegistry, sanearAjustes } from './rooms.js';
import { buildControllerUrl, controllerPath, resolveBaseUrl } from './network.js';
import { obtenerCertificado } from './cert.js';

/*
 * Primera linea que se imprime, antes de montar nada.
 *
 * Esta porque un despliegue en Render se quedo quince minutos sin abrir
 * puerto y sin escribir ni una linea, y con el registro mudo no habia forma
 * de saber si el proceso habia llegado a arrancar, si estaba instalando o si
 * se habia caido antes de empezar. Con esto, el registro distingue los tres
 * casos desde el primer segundo.
 */
console.log(`[arranque] CANDY CAR · node ${process.version} · PORT=${process.env.PORT ?? '(sin definir)'}`);

const PORT = Number(process.env.PORT ?? 8787);
const CONTROLLER_DEV_PORT = Number(process.env.CONTROLLER_PORT ?? 5274);
const TTL_MINUTOS = Number(process.env.PAIRING_TTL_MINUTES ?? 10);
/** HTTPS=1 activa el certificado autofirmado, imprescindible para el movil. */
const USAR_HTTPS = process.env.HTTPS === '1';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizProyecto = path.resolve(aqui, '../../..');
const juegoDist = path.resolve(aqui, '../../game/dist');
const mandoDist = path.resolve(aqui, '../../controller/dist');
/**
 * Servimos los clientes ya compilados si existen, sin mirar NODE_ENV.
 * Es justo lo que necesita el movil: una sola direccion, un solo certificado
 * que aceptar y el WebSocket en el mismo origen que la pagina.
 */
const SERVIR_CLIENTES = fs.existsSync(mandoDist);

const app = express();
app.disable('x-powered-by');
// Limite de tamano de cuerpo: no esperamos cuerpos grandes y asi no se puede
// tumbar el servidor mandando megabytes.
app.use(express.json({ limit: '32kb' }));

const registry = new PairingRegistry(TTL_MINUTOS * 60 * 1000);
const salas = new RoomRegistry();

// --- Comprobacion de salud ---------------------------------------------------
/*
 * Estado del servidor, legible desde el navegador.
 *
 * El juego lo consulta antes de entrar en multijugador para despertar el
 * servicio: el plan gratuito de Render duerme el proceso tras 15 minutos y
 * tarda cerca de un minuto en volver. Pidiendo esto primero, la espera se
 * puede contar y explicar en pantalla en vez de dejar el WebSocket colgado
 * sin que nadie sepa por que.
 *
 * Necesita cabecera de CORS porque lo pide un `fetch` desde otro origen: el
 * juego vive en Firebase Hosting y esto en Render. Se responde solo a los
 * origenes ya autorizados, los mismos que pueden abrir el WebSocket.
 */
app.get('/health', (req, res) => {
  const origin = req.headers.origin;
  if (origin && origenPermitido(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  // Sin cache: lo que se pregunta es si esta vivo AHORA.
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    uptime: Math.round(process.uptime()),
    ...registry.stats,
    ...salas.stats,
  });
});

// --- Estaticos en produccion -------------------------------------------------
// En desarrollo cada cliente tiene su propio servidor de Vite; en produccion
// este proceso sirve los dos, lo que ademas evita problemas de CORS porque
// todo queda en el mismo origen.
if (SERVIR_CLIENTES) {
  if (fs.existsSync(mandoDist)) {
    app.use('/mando', express.static(mandoDist));
    app.get('/mando/*', (_req, res) => res.sendFile(path.join(mandoDist, 'index.html')));
  }
  if (fs.existsSync(juegoDist)) {
    app.use(express.static(juegoDist));
    app.get('*', (_req, res) => res.sendFile(path.join(juegoDist, 'index.html')));
  }
}

const certificado = USAR_HTTPS ? obtenerCertificado(path.join(raizProyecto, 'certs')) : null;

const httpServer = certificado
  ? createHttpsServer({ key: certificado.key, cert: certificado.cert }, app)
  : createHttpServer(app);

// --- Origenes permitidos -----------------------------------------------------
const origenesConfig = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

/**
 * Dos nombres para el mismo sitio.
 *
 * Firebase Hosting publica cada proyecto en `algo.web.app` y también en
 * `algo.firebaseapp.com`. Son la misma web, pero para el navegador son
 * origenes distintos. Si solo se autoriza uno y el jugador entra por el otro,
 * el WebSocket se bloquea y no hay ningun mensaje que lo explique.
 */
function hermanoDeFirebase(origen: string): string | null {
  if (origen.endsWith('.web.app')) {
    return origen.replace(/\.web\.app$/, '.firebaseapp.com');
  }
  if (origen.endsWith('.firebaseapp.com')) {
    return origen.replace(/\.firebaseapp\.com$/, '.web.app');
  }
  return null;
}

function origenPermitido(origin: string | undefined): boolean {
  if (!origin) return true; // peticiones del propio servidor o sin cabecera
  if (origenesConfig.length > 0) {
    if (origenesConfig.includes(origin)) return true;
    // Admitimos el nombre hermano de Firebase aunque solo se haya listado uno.
    const hermano = hermanoDeFirebase(origin);
    return hermano !== null && origenesConfig.includes(hermano);
  }
  // Por defecto: cualquier localhost o IP de red local (desarrollo), mas la
  // URL publica configurada.
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) return true;
  if (/^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(origin)) return true;
  const publica = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, '');
  if (publica && (origin === publica || hermanoDeFirebase(origin) === publica)) return true;
  // Tuneles de desarrollo habituales.
  if (/\.(trycloudflare\.com|ngrok(-free)?\.app|loca\.lt)$/.test(new URL(origin).hostname)) {
    return true;
  }
  return false;
}

const io = new SocketServer(httpServer, {
  // 16 KB es mas que de sobra para nuestros mensajes; limitarlo evita que
  // alguien mande un paquete enorme para consumir memoria.
  maxHttpBufferSize: 16 * 1024,
  pingInterval: 10000,
  pingTimeout: 8000,
  cors: {
    origin: (origin, callback) => {
      if (origenPermitido(origin ?? undefined)) callback(null, true);
      else callback(new Error('Origen no permitido'));
    },
    credentials: false,
  },
});

const salaDe = (sessionId: string): string => `sesion:${sessionId}`;

function opcionesUrl() {
  return {
    publicBaseUrl: process.env.PUBLIC_BASE_URL,
    controllerPort: CONTROLLER_DEV_PORT,
    serverPort: PORT,
    serveClients: SERVIR_CLIENTES,
    https: Boolean(certificado),
  };
}

io.on('connection', (socket) => {
  // ---------------------------------------------------------------------
  // Lado PC: abrir una sesion de emparejamiento
  // ---------------------------------------------------------------------
  socket.on(JUEGO.crearSesion, (payload: unknown) => {
    const slotsCrudos = (payload as { slots?: unknown })?.slots;
    const slots: ControllerSlot[] = Array.isArray(slotsCrudos)
      ? slotsCrudos.slice(0, 8).map((s, i) => ({
          slotId: String((s as ControllerSlot)?.slotId ?? `jugador-${i + 1}`).slice(0, 32),
          label: String((s as ControllerSlot)?.label ?? `Jugador ${i + 1}`).slice(0, 24),
          takenBy: null,
        }))
      : [{ slotId: 'jugador-1', label: 'Jugador 1', takenBy: null }];

    const base = resolveBaseUrl(opcionesUrl());

    const { session, info } = registry.create(socket.id, slots, {
      controllerUrl: '',
      secure: base.secure,
    });
    info.controllerUrl = buildControllerUrl(
      base.base,
      info.code,
      controllerPath({
        publicBaseUrl: process.env.PUBLIC_BASE_URL,
        serveClients: SERVIR_CLIENTES,
        override: process.env.CONTROLLER_PATH,
      }),
    );

    socket.join(salaDe(session.sessionId));
    socket.emit(SERVIDOR.sesionCreada, {
      info,
      slots: session.slots,
      aviso: base.aviso,
      origen: base.origen,
    });

    console.log(
      `[emparejamiento] sesion ${session.sessionId.slice(0, 8)} código ${info.code} -> ${info.controllerUrl}`,
    );
  });

  socket.on(JUEGO.cerrarSesion, () => {
    const session = registry.closeByHost(socket.id);
    if (session) {
      io.to(salaDe(session.sessionId)).emit(SERVIDOR.error, {
        mensaje: 'La partida ha cerrado la conexión.',
        fatal: true,
      });
    }
  });

  /** El PC manda telemetria para un hueco concreto; va solo a ese mando. */
  socket.on(JUEGO.telemetria, (payload: unknown) => {
    const session = registry.getByHost(socket.id);
    if (!session) return;
    const { slotId, telemetry } = (payload ?? {}) as {
      slotId?: string;
      telemetry?: ControllerTelemetry;
    };
    if (!slotId || !telemetry) return;
    for (const conn of session.controllers.values()) {
      if (conn.slotId === slotId) {
        io.to(conn.socketId).emit(SERVIDOR.telemetria, telemetry);
      }
    }
  });

  // ---------------------------------------------------------------------
  // Lado telefono: unirse y mandar el volante
  // ---------------------------------------------------------------------
  socket.on(MANDO.unirse, (payload: unknown, ack?: (r: unknown) => void) => {
    const { code, name, source, personaje } = (payload ?? {}) as {
      code?: string;
      name?: string;
      source?: string;
      personaje?: string;
    };

    const resultado = registry.join(
      socket.id,
      String(code ?? ''),
      String(name ?? ''),
      source === 'sensor' || source === 'tactil' || source === 'deslizador' ? source : 'tactil',
      String(personaje ?? '').slice(0, 24),
    );

    if (!resultado.ok || !resultado.session || !resultado.connection) {
      ack?.({ ok: false, error: resultado.error ?? 'No se pudo conectar.' });
      return;
    }

    const { session, connection } = resultado;
    socket.join(salaDe(session.sessionId));

    ack?.({
      ok: true,
      token: connection.token,
      slotId: connection.slotId,
    });

    io.to(session.hostSocketId).emit(SERVIDOR.mandoConectado, {
      slotId: connection.slotId,
      name: connection.name,
      source: connection.source,
      personaje: connection.personaje,
    });

    console.log(`[emparejamiento] mando "${connection.name}" -> hueco ${connection.slotId}`);
  });

  socket.on(MANDO.entrada, (payload: unknown) => {
    const { seq, t, input } = (payload ?? {}) as Record<string, unknown>;
    const aceptado = registry.acceptInput(socket.id, seq, t, input);
    if (!aceptado) return;

    io.to(aceptado.session.hostSocketId).emit(SERVIDOR.entradaMando, {
      slotId: aceptado.connection.slotId,
      seq,
      t,
      input: aceptado.input,
    });
  });

  socket.on(MANDO.pausa, () => {
    const encontrado = registry.getByController(socket.id);
    if (!encontrado) return;
    io.to(encontrado.session.hostSocketId).emit(SERVIDOR.mandoConectado, {
      slotId: encontrado.connection.slotId,
      name: encontrado.connection.name,
      source: encontrado.connection.source,
      pausa: true,
    });
  });

  /** Medida de latencia: el movil manda su reloj y se lo devolvemos tal cual. */
  socket.on(MANDO.ping, (payload: unknown) => {
    const t = (payload as { t?: number })?.t;
    socket.emit(SERVIDOR.pong, { t, servidor: Date.now() });
  });

  // ---------------------------------------------------------------------
  // Multijugador online
  // ---------------------------------------------------------------------

  /** Avisa a todos los de la sala de cómo está ahora. */
  const difundirEstado = (code: string): void => {
    const sala = salas.todas().find((s) => s.code === code);
    if (!sala) return;
    const estado = sala.estado();
    for (const j of sala.jugadores.values()) {
      if (j.desconectadoEn === null) io.to(j.socketId).emit(SALA_SRV.estado, estado);
    }
  };

  socket.on(SALA.crear, (payload: unknown, ack?: (r: unknown) => void) => {
    const { name, characterId, kartColor, settings } = (payload ?? {}) as Record<string, unknown>;
    const sala = salas.crear(
      socket.id,
      String(name ?? ''),
      String(characterId ?? 'candy'),
      Number(kartColor ?? 0),
    );
    sala.settings = sanearAjustes(settings, sala.settings);
    socket.join(`sala:${sala.code}`);

    const jugador = [...sala.jugadores.values()][0]!;
    ack?.({ ok: true, code: sala.code, racerId: jugador.racerId, token: jugador.token });
    socket.emit(SALA_SRV.estado, sala.estado());
    console.log(`[sala] ${sala.code} creada por ${jugador.name}`);
  });

  socket.on(SALA.unirse, (payload: unknown, ack?: (r: unknown) => void) => {
    const { code, name, characterId, kartColor, token } = (payload ?? {}) as Record<
      string,
      unknown
    >;

    // Primero probamos a recuperar un sitio perdido por una caída.
    if (typeof token === 'string' && token.length > 20) {
      const vuelta = salas.reconectar(socket.id, token);
      if (vuelta) {
        socket.join(`sala:${vuelta.sala.code}`);
        ack?.({
          ok: true,
          code: vuelta.sala.code,
          racerId: vuelta.jugador.racerId,
          token: vuelta.jugador.token,
        });
        difundirEstado(vuelta.sala.code);
        return;
      }
    }

    const r = salas.unirse(
      socket.id,
      String(code ?? ''),
      String(name ?? ''),
      String(characterId ?? 'candy'),
      Number(kartColor ?? 0),
    );
    if (!r.ok || !r.sala || !r.jugador) {
      ack?.({ ok: false, error: r.error ?? 'No se pudo entrar.' });
      return;
    }

    socket.join(`sala:${r.sala.code}`);
    ack?.({
      ok: true,
      code: r.sala.code,
      racerId: r.jugador.racerId,
      token: r.jugador.token,
    });
    difundirEstado(r.sala.code);
    console.log(`[sala] ${r.jugador.name} entra en ${r.sala.code}`);
  });

  socket.on(SALA.listar, (_p: unknown, ack?: (r: unknown) => void) => {
    const listado = salas.publicas();
    ack?.(listado);
    socket.emit(SALA_SRV.listado, listado);
  });

  socket.on(SALA.elegir, (payload: unknown) => {
    const encontrado = salas.jugadorDe(socket.id);
    if (!encontrado || encontrado.sala.fase === 'carrera') return;
    const { characterId, kartColor, name } = (payload ?? {}) as Record<string, unknown>;
    const j = encontrado.jugador;
    if (typeof characterId === 'string') j.characterId = characterId;
    if (typeof kartColor === 'number' && Number.isFinite(kartColor)) {
      j.kartColor = Math.abs(Math.floor(kartColor)) % 4;
    }
    if (typeof name === 'string' && name.trim()) j.name = name.trim().slice(0, 16);
    difundirEstado(encontrado.sala.code);
  });

  socket.on(SALA.listo, (payload: unknown) => {
    const encontrado = salas.jugadorDe(socket.id);
    if (!encontrado) return;
    encontrado.jugador.listo = Boolean((payload as { listo?: boolean })?.listo);
    difundirEstado(encontrado.sala.code);
  });

  socket.on(SALA.ajustes, (payload: unknown) => {
    const encontrado = salas.jugadorDe(socket.id);
    if (!encontrado) return;
    const { sala, jugador } = encontrado;
    // Solo el anfitrión cambia las reglas: si no, cualquiera podría cambiar
    // la pista en el último segundo.
    if (sala.anfitrionId !== jugador.racerId || sala.fase === 'carrera') return;
    sala.settings = sanearAjustes(payload, sala.settings);
    difundirEstado(sala.code);
  });

  socket.on(SALA.empezar, (_p: unknown, ack?: (r: unknown) => void) => {
    const encontrado = salas.jugadorDe(socket.id);
    if (!encontrado) return;
    const { sala, jugador } = encontrado;
    if (sala.anfitrionId !== jugador.racerId) {
      ack?.({ ok: false, error: 'Solo el anfitrión puede dar la salida.' });
      return;
    }
    const puede = sala.puedeEmpezar();
    if (!puede.ok) {
      ack?.({ ok: false, error: puede.motivo });
      return;
    }

    sala.empezar();
    ack?.({ ok: true });
    const arranque = {
      trackId: sala.settings.trackId,
      laps: sala.settings.laps,
      difficulty: sala.settings.difficulty,
      corredores: sala.ordenCorredores.map((id) => {
        const j = sala.jugadores.get(id);
        const r = sala.sim!.getRacer(id)!;
        return {
          id,
          name: r.setup.name,
          kind: r.setup.kind,
          characterId: r.setup.characterId,
          kartColor: r.setup.kartColor,
          esHumano: Boolean(j),
        };
      }),
    };
    io.to(`sala:${sala.code}`).emit(SALA_SRV.empezando, arranque);
    difundirEstado(sala.code);
    console.log(`[sala] ${sala.code} arranca en ${sala.settings.trackId}`);
  });

  socket.on(SALA.entrada, (payload: unknown) => {
    const encontrado = salas.jugadorDe(socket.id);
    if (!encontrado) return;
    const { seq, input } = (payload ?? {}) as { seq?: number; input?: InputState };
    if (typeof seq !== 'number' || !Number.isFinite(seq)) return;
    encontrado.sala.recibirEntrada(
      encontrado.jugador.racerId,
      Math.floor(seq),
      sanearEntradaJuego(input),
    );
  });

  socket.on(SALA.ping, (payload: unknown) => {
    const t = (payload as { t?: number })?.t;
    const encontrado = salas.jugadorDe(socket.id);
    socket.emit(SALA_SRV.pong, { t, servidor: Date.now() });
    const medido = (payload as { medido?: number })?.medido;
    if (encontrado && typeof medido === 'number' && Number.isFinite(medido)) {
      encontrado.jugador.pingMs = Math.max(0, Math.min(9999, Math.round(medido)));
    }
  });

  socket.on(SALA.revancha, () => {
    const encontrado = salas.jugadorDe(socket.id);
    if (!encontrado) return;
    const { sala, jugador } = encontrado;
    if (sala.anfitrionId !== jugador.racerId) return;
    sala.revancha();
    difundirEstado(sala.code);
  });

  socket.on(SALA.salir, () => {
    const sala = salas.salir(socket.id);
    if (sala) {
      socket.leave(`sala:${sala.code}`);
      difundirEstado(sala.code);
    }
  });

  // ---------------------------------------------------------------------
  // Desconexiones
  // ---------------------------------------------------------------------
  socket.on('disconnect', () => {
    // ¿Estaba en una sala de multijugador?
    const enSala = salas.desconectar(socket.id);
    if (enSala) {
      const estado = enSala.sala.estado();
      for (const j of enSala.sala.jugadores.values()) {
        if (j.desconectadoEn === null) io.to(j.socketId).emit(SALA_SRV.estado, estado);
      }
      console.log(`[sala] ${enSala.jugador.name} se desconecta de ${enSala.sala.code}`);
    }

    // ¿Era un mando?
    const soltado = registry.detach(socket.id);
    if (soltado) {
      io.to(soltado.session.hostSocketId).emit(SERVIDOR.mandoDesconectado, {
        slotId: soltado.connection.slotId,
        name: soltado.connection.name,
      });
      console.log(`[emparejamiento] mando "${soltado.connection.name}" desconectado`);
      return;
    }

    // ¿Era el PC?
    const session = registry.closeByHost(socket.id);
    if (session) {
      io.to(salaDe(session.sessionId)).emit(SERVIDOR.error, {
        mensaje: 'Se ha perdido la conexión con el PC.',
        fatal: true,
      });
    }
  });
});

// Limpieza periodica de sesiones caducadas.
setInterval(() => registry.purge(), 60_000).unref();
setInterval(() => salas.limpiar(GRACIA_DESCONEXION_S * 1000), 15_000).unref();

/**
 * Bucle de las carreras online.
 *
 * La simulación avanza a paso fijo (dentro de `Room.tick`) y las instantáneas
 * salen cada 50 ms, no en cada paso: enviar 60 fotos por segundo a 8 jugadores
 * sería desperdiciar ancho de banda para un detalle que nadie percibe, porque
 * el cliente interpola entre las que recibe.
 */
let ultimaInstantanea = 0;
setInterval(() => {
  const ahora = Date.now();
  const tocaInstantanea = ahora - ultimaInstantanea >= SNAPSHOT_INTERVAL_MS;
  if (tocaInstantanea) ultimaInstantanea = ahora;

  for (const sala of salas.todas()) {
    if (sala.fase !== 'carrera') continue;

    const termino = sala.tick();
    if (termino) {
      /*
       * El resultado se manda y aqui se acaba el trabajo del servidor.
       *
       * Las estadisticas publicas las escribe el jugador en su perfil de
       * Firestore, pero con ESTO: con los resultados que acaba de calcular
       * la simulacion de aqui, no con lo que haya visto su navegador. Ver
       * `carreraParaPerfil` en el juego.
       *
       * Antes se anotaban tambien aqui, en un almacen de cuentas propio.
       * Sobraba por dos lados: las cuentas se mudaron a Firebase y ningun
       * cliente volvia a leer ese almacen, y el disco de Render es efimero,
       * asi que lo que se escribia duraba hasta el siguiente despliegue.
       */
      io.to(`sala:${sala.code}`).emit(SALA_SRV.resultados, sala.resultados);
      io.to(`sala:${sala.code}`).emit(SALA_SRV.estado, sala.estado());
      continue;
    }

    if (tocaInstantanea) {
      const foto = sala.instantanea();
      if (foto) io.to(`sala:${sala.code}`).emit(SALA_SRV.instantanea, foto);
    }
  }
}, 8).unref();

/** Recorta la entrada que llega de un cliente. Nunca se confía en ella. */
function sanearEntradaJuego(raw: unknown): InputState {
  const o = (raw ?? {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
    return n < min ? min : n > max ? max : n;
  };
  return {
    steer: num(o.steer, -1, 1),
    throttle: num(o.throttle, 0, 1),
    brake: num(o.brake, 0, 1),
    drift: o.drift === true,
    item: o.item === true,
    nitro: o.nitro === true,
    respawn: o.respawn === true,
    habilidad: o.habilidad === true,
  };
}

/*
 * Si abrir el puerto falla, se dice y se sale.
 *
 * Sin esto, un error aqui deja el proceso vivo y callado: el alojamiento no
 * ve ningun puerto abierto, espera su tiempo y acaba cancelando el despliegue
 * con un «no open ports detected» que no explica nada.
 */
httpServer.on('error', (e: NodeJS.ErrnoException) => {
  console.error(`[arranque] no se pudo abrir el puerto ${PORT}: ${e.code ?? ''} ${e.message}`);
  process.exit(1);
});

// Y lo mismo con cualquier fallo que nadie recoja: mejor morir con el motivo
// escrito que seguir en pie sin servir a nadie.
process.on('uncaughtException', (e) => {
  console.error('[arranque] error no capturado:', e);
  process.exit(1);
});
process.on('unhandledRejection', (e) => {
  console.error('[arranque] promesa rechazada sin capturar:', e);
  process.exit(1);
});

// Escuchamos en todas las interfaces: si solo escuchara en localhost, el
// telefono no podria conectarse aunque estuviera en el mismo WiFi.
httpServer.listen(PORT, '0.0.0.0', () => {
  const base = resolveBaseUrl(opcionesUrl());
  const esquema = certificado ? 'https' : 'http';

  console.log(`\n  CANDY CAR · servidor en ${esquema}://localhost:${PORT}`);
  if (certificado) {
    console.log(
      `  HTTPS con certificado propio${certificado.nuevo ? ' (recién generado)' : ''}` +
        (certificado.ip ? ` para ${certificado.ip}` : ''),
    );
  }
  console.log(`  Clientes servidos por este proceso: ${SERVIR_CLIENTES ? 'sí' : 'no'}`);
  console.log(`  URL del mando: ${base.base}  (origen: ${base.origen})`);
  if (base.aviso) console.log(`  AVISO: ${base.aviso}`);

  // Un despliegue sin estas variables arranca igual y parece correcto, pero
  // el navegador bloquea el WebSocket y el QR lleva a una pagina que no es.
  // Es un fallo silencioso, asi que conviene gritarlo en los registros.
  if (process.env.NODE_ENV === 'production') {
    const faltan: string[] = [];
    if (!process.env.PUBLIC_BASE_URL) faltan.push('PUBLIC_BASE_URL');
    if (!process.env.ALLOWED_ORIGINS) faltan.push('ALLOWED_ORIGINS');
    if (faltan.length > 0) {
      console.log('');
      console.log('  ########################################################');
      console.log(`  ## FALTAN VARIABLES DE ENTORNO: ${faltan.join(', ')}`);
      console.log('  ## Sin PUBLIC_BASE_URL el codigo QR del movil no lleva');
      console.log('  ## a ninguna parte. Sin ALLOWED_ORIGINS el navegador');
      console.log('  ## bloquea la conexion y el multijugador no conecta.');
      console.log('  ########################################################');
    }
  }
  if (certificado) {
    console.log('');
    console.log('  En el móvil, la primera vez Safari o Chrome avisarán de que la conexión');
    console.log('  no es privada: es normal con un certificado propio. Acepta y continúa.');
  }
  console.log('');
});
