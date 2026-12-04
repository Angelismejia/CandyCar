/**
 * Escribe la configuración web de Firebase antes de compilar.
 *
 * ¿Por qué no está en el repositorio, si no es secreta?
 *
 * No lo es: la configuración web de Firebase viaja dentro del JavaScript que
 * descarga cualquier jugador, y Google la documenta como pública. Lo que
 * protege los datos son las reglas de `firestore.rules`, que se aplican en los
 * servidores de Google y no en el navegador.
 *
 * Pero los escáneres de secretos de GitHub no distinguen una clave web de
 * Firebase de una clave de servidor de verdad, y abren una alerta cada vez que
 * la ven. La alerta recomienda revocar la clave, que es justo lo que NO hay que
 * hacer: revocarla rompe el juego entero. Tener la alerta abierta sin más es
 * peor que inofensivo: acostumbra a ignorar los avisos de seguridad, y el día
 * que se filtre algo de verdad pasará desapercibido entre el ruido.
 *
 * Así que la clave no se guarda: se pide a Firebase en el momento de compilar,
 * con las credenciales que el despliegue ya tiene. No hay nada que configurar
 * ni que mantener sincronizado a mano.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const proyecto = process.argv[2] ?? 'candy-car-39eec';
const servidor = process.argv[3] ?? 'https://candycar.onrender.com';

function configDeFirebase() {
  const bruto = execFileSync(
    process.platform === 'win32' ? 'firebase.cmd' : 'firebase',
    ['apps:sdkconfig', 'WEB', '--project', proyecto, '--json'],
    { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
  );
  const respuesta = JSON.parse(bruto);
  const c = respuesta.result?.sdkConfig ?? respuesta.result;
  if (!c?.apiKey || !c?.appId) {
    throw new Error('Firebase no devolvió una configuración web utilizable.');
  }
  return c;
}

const c = configDeFirebase();

const contenido = [
  '# GENERADO AL COMPILAR. No se sube al repositorio.',
  '# Lo escribe scripts/escribir-env-firebase.mjs pidiéndoselo a Firebase.',
  `VITE_FIREBASE_API_KEY=${c.apiKey}`,
  `VITE_FIREBASE_AUTH_DOMAIN=${c.authDomain}`,
  `VITE_FIREBASE_PROJECT_ID=${c.projectId}`,
  `VITE_FIREBASE_STORAGE_BUCKET=${c.storageBucket}`,
  `VITE_FIREBASE_MESSAGING_SENDER_ID=${c.messagingSenderId}`,
  `VITE_FIREBASE_APP_ID=${c.appId}`,
  `VITE_SERVER_URL=${servidor}`,
  '',
].join('\n');

for (const app of ['game', 'controller']) {
  const destino = path.join(raiz, 'apps', app, '.env.production.local');
  fs.writeFileSync(destino, contenido, 'utf8');
  console.log(`  escrito  apps/${app}/.env.production.local`);
}

// Se confirma que salió del proyecto esperado, pero no se imprime la clave:
// los registros de las acciones de GitHub son públicos en un repo público.
console.log(`  proyecto ${c.projectId}`);
console.log(`  servidor ${servidor}`);
