/**
 * Las unidades de `setViewport`, vigiladas desde el codigo fuente.
 *
 * Este test es raro a proposito: lee el fichero en vez de ejecutarlo. La
 * razon es que el fallo que vigila no se puede reproducir ni con un test
 * normal ni jugando en un ordenador.
 *
 * Que paso: el render de un jugador llamaba
 *
 *     renderer.setViewport(0, 0, canvas.width, canvas.height)
 *
 * y eso esta mal por un factor de pixelRatio al cuadrado. En three.js
 * (comprobado en `three/build/three.cjs`):
 *
 *   - `setSize(w, h)` hace `canvas.width = floor(w * pixelRatio)`. O sea
 *     que `canvas.width` esta en pixeles de DISPOSITIVO.
 *   - `setViewport(x, y, w, h)` hace `multiplyScalar(pixelRatio)`. O sea
 *     que espera pixeles CSS y multiplica el solo.
 *
 * En un ordenador el pixelRatio es 1, uno al cuadrado es uno y no se nota
 * nada: el juego se veia perfecto en el monitor y en cada prueba que se
 * hizo. En un telefono el pixelRatio es 2 y la vista salia cuatro veces mas
 * grande que el lienzo; como el origen en OpenGL es la esquina de abajo a
 * la izquierda, lo que se veia era ese cuadrante ampliado. El juego estuvo
 * tres dias injugable en el movil por esto, y se busco en la camara, en la
 * hoja de estilos y en los presets de calidad antes de mirar aqui.
 *
 * Un test de verdad necesitaria WebGL con un pixelRatio distinto de 1, que
 * es justo lo que no hay en el entorno de pruebas. Mirar la fuente cuesta
 * dos lineas y cierra la puerta.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const FUENTE = readFileSync(
  fileURLToPath(new URL('../src/engine/RaceEngine.ts', import.meta.url)),
  'utf8',
);

describe('unidades del viewport', () => {
  it('nunca le pasa pixeles de dispositivo a setViewport ni a setScissor', () => {
    // Las llamadas, con sus argumentos, sin contar el texto de los comentarios.
    const sinComentarios = FUENTE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const llamadas = [...sinComentarios.matchAll(/set(?:Viewport|Scissor)\(([^)]*)\)/g)].map(
      (m) => m[1]!,
    );

    // Que haya alguna: si el render se reescribe y desaparecen, este test
    // dejaria de vigilar nada y pasaria igual.
    expect(llamadas.length).toBeGreaterThan(0);

    const culpables = llamadas.filter((args) => /canvas\.(width|height)/.test(args));
    expect(
      culpables,
      `setViewport/setScissor en pixeles de dispositivo: ${culpables.join(' | ')}`,
    ).toEqual([]);
  });

  it('el tamano del lienzo se mide en pixeles CSS', () => {
    // `setSize` tambien va en pixeles CSS, y de ahi salen `clientWidth` y
    // `clientHeight`. Es la otra mitad del mismo contrato.
    const sinComentarios = FUENTE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const llamadas = [...sinComentarios.matchAll(/setSize\(([^)]*)\)/g)].map((m) => m[1]!);
    expect(llamadas.length).toBeGreaterThan(0);
    for (const args of llamadas) {
      expect(args).not.toMatch(/canvas\.(width|height)/);
    }
  });
});
