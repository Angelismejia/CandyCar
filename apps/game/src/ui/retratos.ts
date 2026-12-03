/**
 * Rutas de las ilustraciones de los pilotos.
 *
 * Vive en la app del juego y no en `packages/shared` a propósito: el paquete
 * compartido también lo usa el servidor, que no tiene carpeta de imágenes ni
 * necesita saber nada de rutas web.
 *
 * Los archivos están en `apps/game/public/img/personajes/`. Se sirve WebP
 * (unos 90 KB cada uno) con PNG de respaldo para navegadores antiguos.
 */

import type { CharacterId } from '@candy-car/shared';

export interface Retrato {
  webp: string;
  png: string;
}

export function retratoDe(id: CharacterId | string): Retrato {
  const base = `/img/personajes/${id}`;
  return { webp: `${base}.webp`, png: `${base}.png` };
}
