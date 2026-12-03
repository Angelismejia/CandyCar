/**
 * Arranca CANDY CAR en «modo móvil»: un solo servidor HTTPS que sirve el
 * juego, el mando y el WebSocket desde la misma dirección.
 *
 * Es el único montaje con el que los sensores de movimiento funcionan de
 * verdad en un iPhone o en un Android:
 *   - https  -> el navegador permite pedir permiso de movimiento
 *   - un solo origen -> el WebSocket no se bloquea por el certificado propio
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const hijo = spawn(
  process.execPath,
  [path.join(raiz, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(raiz, 'apps', 'server', 'src', 'index.ts')],
  {
    stdio: 'inherit',
    env: { ...process.env, HTTPS: '1', NODE_ENV: 'production' },
  },
);

hijo.on('exit', (codigo) => process.exit(codigo ?? 0));
