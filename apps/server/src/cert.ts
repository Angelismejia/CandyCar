/**
 * Certificado HTTPS propio para jugar desde el móvil.
 *
 * Por qué hace falta, explicado sin rodeos:
 *
 * Los navegadores solo entregan los sensores de movimiento (el acelerómetro
 * que convierte el teléfono en volante) a páginas servidas en «contexto
 * seguro», es decir https. En iPhone esto es absoluto: con http el método
 * `DeviceOrientationEvent.requestPermission()` ni siquiera existe, así que no
 * hay forma de pedir el permiso. Por eso una IP de la red local por http sirve
 * para el volante táctil pero nunca para el de movimiento.
 *
 * La solución rápida y gratis es un certificado autofirmado. Safari mostrará
 * un aviso de «conexión no privada» la primera vez; se acepta una vez y a
 * partir de ahí la página ya es un contexto seguro y los sensores funcionan.
 *
 * Detalle que importa: el certificado incluye la IP de la red local en el
 * campo de nombres alternativos (SAN). Sin eso, Safari rechaza la conexión sin
 * dar siquiera la opción de continuar.
 */

import fs from 'node:fs';
import path from 'node:path';
import selfsigned from 'selfsigned';
import { detectLanIp } from './network.js';

export interface Certificado {
  key: string;
  cert: string;
  /** Rutas donde quedaron guardados, para poder decírselo al usuario. */
  rutaKey: string;
  rutaCert: string;
  /** IP incluida en el certificado. */
  ip: string | null;
  /** true si se acaba de generar en esta ejecución. */
  nuevo: boolean;
}

/**
 * Carga el certificado del disco, o lo genera si no existe o si la IP de la
 * red ha cambiado (pasa al cambiar de WiFi, y entonces el viejo ya no vale).
 */
export function obtenerCertificado(carpeta: string): Certificado {
  const rutaKey = path.join(carpeta, 'key.pem');
  const rutaCert = path.join(carpeta, 'cert.pem');
  const rutaMeta = path.join(carpeta, 'meta.json');
  const ip = detectLanIp();

  if (fs.existsSync(rutaKey) && fs.existsSync(rutaCert)) {
    let ipGuardada: string | null = null;
    try {
      ipGuardada = (JSON.parse(fs.readFileSync(rutaMeta, 'utf8')) as { ip?: string }).ip ?? null;
    } catch {
      ipGuardada = null;
    }
    if (ipGuardada === ip) {
      return {
        key: fs.readFileSync(rutaKey, 'utf8'),
        cert: fs.readFileSync(rutaCert, 'utf8'),
        rutaKey,
        rutaCert,
        ip,
        nuevo: false,
      };
    }
  }

  // Nombres por los que se podrá acceder al servidor.
  const altNames: { type: number; value?: string; ip?: string }[] = [
    { type: 2, value: 'localhost' },
    { type: 7, ip: '127.0.0.1' },
  ];
  if (ip) altNames.push({ type: 7, ip });

  const pems = selfsigned.generate([{ name: 'commonName', value: ip ?? 'localhost' }], {
    days: 365,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: false },
      {
        name: 'keyUsage',
        digitalSignature: true,
        keyEncipherment: true,
      },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames },
    ],
  });

  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(rutaKey, pems.private);
  fs.writeFileSync(rutaCert, pems.cert);
  fs.writeFileSync(rutaMeta, JSON.stringify({ ip, creado: new Date().toISOString() }, null, 2));

  return { key: pems.private, cert: pems.cert, rutaKey, rutaCert, ip, nuevo: true };
}
