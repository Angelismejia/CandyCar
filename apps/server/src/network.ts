/**
 * Resolucion de la URL publica que va dentro del codigo QR.
 *
 * Es la parte del emparejamiento que mas falla en la practica, por una razon
 * muy concreta: el PC se llama a si mismo `localhost`, pero para el telefono
 * `localhost` es el propio telefono. Un QR con `http://localhost:5273` no
 * lleva a ninguna parte.
 *
 * Orden de preferencia:
 *   1. PUBLIC_BASE_URL del entorno. Es lo correcto en produccion y con tunel.
 *   2. La IP de la red local del PC. Funciona si el movil esta en el mismo
 *      WiFi, que es el caso normal en casa.
 *
 * Aviso importante sobre los sensores: los navegadores solo entregan los datos
 * del acelerometro y la brujula en "contexto seguro" (https, o localhost). Una
 * IP local por http sirve para el volante tactil, pero NO para el volante por
 * movimiento. Para eso hace falta https, y la forma mas rapida de tenerlo en
 * desarrollo es un tunel (ver docs/DEPLOYMENT.md).
 */

import { networkInterfaces } from 'node:os';

/** Devuelve la primera IPv4 de red local que no sea interna ni virtual. */
export function detectLanIp(): string | null {
  const interfaces = networkInterfaces();
  const candidatas: { nombre: string; ip: string }[] = [];

  for (const [nombre, direcciones] of Object.entries(interfaces)) {
    if (!direcciones) continue;
    for (const dir of direcciones) {
      if (dir.family !== 'IPv4' || dir.internal) continue;
      candidatas.push({ nombre, ip: dir.address });
    }
  }

  if (candidatas.length === 0) return null;

  // Las interfaces de maquinas virtuales, Docker y WSL suelen tener nombres
  // reconocibles y una IP a la que el telefono NO llega. Las dejamos las
  // ultimas en vez de descartarlas, por si son lo unico que hay.
  const sospechosa = /virtual|vmware|vbox|docker|wsl|hyper-v|loopback|tailscale|zerotier/i;
  const ordenadas = [
    ...candidatas.filter((c) => !sospechosa.test(c.nombre)),
    ...candidatas.filter((c) => sospechosa.test(c.nombre)),
  ];

  // Entre las normales, preferimos los rangos domesticos tipicos.
  const domestica = ordenadas.find(
    (c) => c.ip.startsWith('192.168.') || c.ip.startsWith('10.'),
  );

  return (domestica ?? ordenadas[0])!.ip;
}

export interface BaseUrlResult {
  /** Base sin barra final. */
  base: string;
  secure: boolean;
  /** De donde salio, para poder explicarselo al usuario. */
  origen: 'PUBLIC_BASE_URL' | 'red-local' | 'localhost';
  /** Mensaje para la consola del servidor y para la pantalla del juego. */
  aviso: string | null;
}

export interface BaseUrlOptions {
  publicBaseUrl?: string;
  /** Puerto del servidor de Vite del mando (solo en desarrollo). */
  controllerPort: number;
  /** Puerto de este servidor. */
  serverPort: number;
  /** true si este mismo servidor sirve el mando ya compilado. */
  serveClients: boolean;
  /** true si este servidor escucha por https. */
  https: boolean;
}

/**
 * Calcula la base de la URL del mando.
 *
 * El caso que de verdad importa es el del movil: cuando el servidor sirve el
 * mando compilado por https, todo cuelga del mismo origen. Eso no es un
 * detalle de comodidad, es lo que hace que funcione: si el mando estuviera en
 * un origen y el WebSocket en otro, con certificado autofirmado el navegador
 * bloquearia la conexion sin avisar siquiera.
 */
export function resolveBaseUrl(opts: BaseUrlOptions): BaseUrlResult {
  const configurada = opts.publicBaseUrl?.trim();

  if (configurada && !/cambia-esto/.test(configurada)) {
    const base = configurada.replace(/\/+$/, '');
    const secure = base.startsWith('https://');
    return {
      base,
      secure,
      origen: 'PUBLIC_BASE_URL',
      aviso: secure
        ? null
        : 'PUBLIC_BASE_URL no usa https: el telefono no podra usar los sensores de movimiento.',
    };
  }

  const ip = detectLanIp();
  const esquema = opts.https ? 'https' : 'http';

  if (ip) {
    // Si servimos el mando nosotros, el puerto es el nuestro; si no, el de Vite.
    const puerto = opts.serveClients ? opts.serverPort : opts.controllerPort;
    const base = `${esquema}://${ip}:${puerto}`;

    let aviso: string | null = null;
    if (!opts.https) {
      aviso =
        'El servidor escucha por http, asi que el movil solo tendra volante tactil: ' +
        'ni iPhone ni Android entregan los sensores de movimiento fuera de https. ' +
        'Para el volante por movimiento usa: npm run movil';
    } else if (!opts.serveClients) {
      aviso =
        'El mando se sirve desde Vite en otro puerto. Con certificado autofirmado el ' +
        'navegador puede bloquear el WebSocket por ser otro origen. Usa: npm run movil';
    }

    return { base, secure: opts.https, origen: 'red-local', aviso };
  }

  return {
    base: `${esquema}://localhost:${opts.serveClients ? opts.serverPort : opts.controllerPort}`,
    secure: opts.https,
    origen: 'localhost',
    aviso:
      'No se detecto ninguna IP de red local. El codigo QR apuntara a localhost y NO funcionara ' +
      'desde el telefono. Conectate a una red WiFi o configura PUBLIC_BASE_URL en el archivo .env.',
  };
}

/**
 * Une la base con la ruta del mando y el codigo de emparejamiento.
 *
 * La ruta cambia segun quien sirva el mando:
 *  - Firebase Hosting o este mismo servidor con los clientes compilados: /mando
 *  - Vite en su propio puerto durante el desarrollo: la raiz
 *
 * Equivocarse aqui no da ningun error: simplemente el QR lleva a una pagina
 * que no es el mando, y el jugador no entiende por que no funciona.
 */
export function buildControllerUrl(base: string, code: string, ruta: string): string {
  const limpia = ruta === '/' ? '' : ruta.replace(/\/+$/, '');
  return `${base}${limpia}/?c=${encodeURIComponent(code)}`;
}

/** Decide en que ruta vive el mando. */
export function controllerPath(opts: {
  publicBaseUrl?: string;
  serveClients: boolean;
  override?: string;
}): string {
  if (opts.override) return opts.override;
  // Con URL publica configurada, el mando lo sirve Firebase Hosting en /mando.
  if (opts.publicBaseUrl && !/cambia-esto/.test(opts.publicBaseUrl)) return '/mando';
  return opts.serveClients ? '/mando' : '/';
}
