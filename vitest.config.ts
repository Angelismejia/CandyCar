import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

/**
 * Los paquetes compartidos se resuelven directamente a su codigo fuente.
 * Asi los tests corren sin compilar nada antes, y lo que se prueba es
 * exactamente el mismo codigo que cargan el juego y el servidor.
 */
const resolveSrc = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@candy-car/shared': resolveSrc('./packages/shared/src/index.ts'),
      '@candy-car/physics': resolveSrc('./packages/physics/src/index.ts'),
    },
  },
  test: {
    include: ['packages/**/test/**/*.test.ts', 'apps/**/test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
