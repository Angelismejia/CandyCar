/**
 * Junta los dos clientes compilados en una sola carpeta para Firebase Hosting.
 *
 * Firebase Hosting publica un único directorio, pero CANDY CAR tiene dos
 * aplicaciones distintas: el juego y el volante del móvil. Se colocan así:
 *
 *   dist-hosting/          -> el juego
 *   dist-hosting/mando/    -> el volante del teléfono
 *
 * Que compartan dominio no es un detalle de comodidad: el móvil abre
 * `/mando`, y al estar en el mismo origen que el resto no hay líos de CORS ni
 * de certificados. Y al ser un dominio real con certificado de verdad, los
 * sensores de movimiento del teléfono funcionan sin ningún aviso.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const destino = path.join(raiz, 'dist-hosting');
const juego = path.join(raiz, 'apps', 'game', 'dist');
const mando = path.join(raiz, 'apps', 'controller', 'dist');

function comprobar(carpeta, nombre) {
  if (!fs.existsSync(path.join(carpeta, 'index.html'))) {
    console.error(`\n  Falta la compilación de ${nombre}.`);
    console.error('  Ejecuta antes:  npm run build:clientes\n');
    process.exit(1);
  }
}

comprobar(juego, 'el juego');
comprobar(mando, 'el mando');

// Se borra lo anterior para que no queden archivos de una compilación vieja
// mezclados con los nuevos.
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });

fs.cpSync(juego, destino, { recursive: true });
fs.cpSync(mando, path.join(destino, 'mando'), { recursive: true });

function pesar(carpeta) {
  let total = 0;
  for (const entrada of fs.readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = path.join(carpeta, entrada.name);
    total += entrada.isDirectory() ? pesar(ruta) : fs.statSync(ruta).size;
  }
  return total;
}

console.log(`\n  dist-hosting listo — ${Math.round(pesar(destino) / 1024)} KB`);
console.log('    /          el juego');
console.log('    /mando     el volante del teléfono\n');
