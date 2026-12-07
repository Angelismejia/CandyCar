/**
 * Despertar el servidor de carreras antes de entrar en multijugador.
 *
 * El plan gratuito de Render duerme el proceso tras quince minutos sin
 * visitas y tarda cerca de un minuto en volver. Sin avisar, eso se ve como
 * un botón que no hace nada: el WebSocket se queda intentándolo y el jugador
 * se va antes de que el servidor despierte.
 *
 * Esto pregunta por `/health` hasta que contesta, cuenta el tiempo y publica
 * en qué fase va, para que la pantalla pueda explicarlo.
 *
 * Qué NO hace, a propósito: no se llama al abrir el juego. El juego vive en
 * Firebase Hosting y carga al instante; las carreras contra la IA, el
 * campeonato, la contrarreloj, el perfil y los amigos funcionan sin tocar
 * Render. Poner una pantalla de «conectando» al arrancar haría parecer roto
 * un juego que está entero. Solo se despierta donde hace falta de verdad:
 * multijugador online, volante del móvil y modo fiesta.
 */

/** Dónde vive el servidor de carreras. */
function urlDelServidor(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env.replace(/\/+$/, '');
  return location.origin;
}

export type FaseConexion =
  /** Nadie lo ha pedido todavía. */
  | 'inactivo'
  /** Preguntando. Menos de 30 s: lo normal. */
  | 'conectando'
  /** Más de 30 s: el servicio estaba dormido y está arrancando. */
  | 'tardando'
  /** Contestó: se puede entrar. */
  | 'listo'
  /** Más de 120 s sin respuesta: se deja de insistir. */
  | 'fallo';

export interface EstadoConexion {
  fase: FaseConexion;
  /** Segundos que lleva esperando el intento actual. */
  segundos: number;
  /** Cuántas veces se ha preguntado en este intento. */
  intentos: number;
}

/** A los 30 s se cambia el mensaje: ya no es «un momento», es «está arrancando». */
const AVISO_TARDANZA_MS = 30_000;
/** A los 120 s se deja de insistir y se ofrece reintentar a mano. */
const LIMITE_MS = 120_000;
/** Cuánto vale una respuesta buena antes de volver a comprobar. */
const VIGENCIA_MS = 60_000;
/** Lo que se espera por cada intento suelto. */
const TIEMPO_POR_INTENTO_MS = 9_000;

let estado: EstadoConexion = { fase: 'inactivo', segundos: 0, intentos: 0 };
let oyentes = new Set<(e: EstadoConexion) => void>();
/** Promesa del intento en curso: evita despertar dos veces a la vez. */
let enCurso: Promise<boolean> | null = null;
/** Cuándo contestó por última vez, para no preguntar en cada pantalla. */
let ultimoOk = 0;
let cronometro: number | null = null;

function publicar(cambios: Partial<EstadoConexion>): void {
  estado = { ...estado, ...cambios };
  for (const oyente of oyentes) oyente(estado);
}

export function estadoConexion(): EstadoConexion {
  return estado;
}

export function suscribirConexion(cb: (e: EstadoConexion) => void): () => void {
  oyentes.add(cb);
  cb(estado);
  return () => {
    oyentes.delete(cb);
  };
}

/** Una pregunta suelta, con su propio tiempo máximo. */
async function preguntar(): Promise<boolean> {
  const corte = new AbortController();
  const aborto = window.setTimeout(() => corte.abort(), TIEMPO_POR_INTENTO_MS);
  try {
    const r = await fetch(`${urlDelServidor()}/health`, {
      signal: corte.signal,
      cache: 'no-store',
    });
    return r.ok;
  } catch {
    // Dormido, sin red o tardó más de la cuenta. El bucle decide si insiste.
    return false;
  } finally {
    window.clearTimeout(aborto);
  }
}

const dormir = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));

/**
 * Se asegura de que el servidor está despierto.
 *
 * Si ya contestó hace poco, vuelve enseguida y no se pregunta otra vez: al
 * entrar en multijugador y luego en emparejar no tiene sentido despertarlo
 * dos veces.
 *
 * Si ya hay un intento en marcha, se devuelve ese mismo: dos pantallas
 * pidiéndolo a la vez no deben abrir dos tandas de peticiones.
 */
export function asegurarServidor(): Promise<boolean> {
  if (Date.now() - ultimoOk < VIGENCIA_MS) return Promise.resolve(true);
  if (enCurso) return enCurso;

  const inicio = Date.now();
  publicar({ fase: 'conectando', segundos: 0, intentos: 0 });

  if (cronometro !== null) window.clearInterval(cronometro);
  cronometro = window.setInterval(() => {
    const segundos = Math.floor((Date.now() - inicio) / 1000);
    publicar({
      segundos,
      fase:
        estado.fase === 'conectando' && Date.now() - inicio > AVISO_TARDANZA_MS
          ? 'tardando'
          : estado.fase,
    });
  }, 1000);

  const parar = (): void => {
    if (cronometro !== null) window.clearInterval(cronometro);
    cronometro = null;
    enCurso = null;
  };

  enCurso = (async () => {
    let intento = 0;
    while (Date.now() - inicio < LIMITE_MS) {
      intento++;
      publicar({ intentos: intento });

      if (await preguntar()) {
        ultimoOk = Date.now();
        publicar({ fase: 'listo' });
        parar();
        return true;
      }

      /*
        Espera creciente: 1, 2, 4 y de ahí 8 segundos.

        Un servicio que está arrancando no responde antes por preguntárselo
        más veces, y machacarlo solo gasta la cuota del plan gratuito. Con el
        tope en 8 s se sigue preguntando a menudo sin convertirlo en una
        tormenta de peticiones.
      */
      const espera = Math.min(8000, 1000 * 2 ** (intento - 1));
      if (Date.now() - inicio + espera >= LIMITE_MS) break;
      await dormir(espera);
    }

    publicar({ fase: 'fallo' });
    parar();
    return false;
  })();

  return enCurso;
}

/** Volver a intentarlo tras un fallo, desde el botón de la pantalla. */
export function reintentarConexion(): Promise<boolean> {
  ultimoOk = 0;
  enCurso = null;
  return asegurarServidor();
}

/**
 * Da por buena la conexión sin preguntar.
 *
 * La usa el cliente de salas cuando su WebSocket conecta: si el socket está
 * en pie, el servidor está despierto y preguntar por `/health` sobra.
 */
export function marcarServidorVivo(): void {
  ultimoOk = Date.now();
  if (estado.fase !== 'listo') publicar({ fase: 'listo' });
}
