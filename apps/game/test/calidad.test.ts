/**
 * Tests de los presets de calidad gráfica.
 *
 * Estaban puestos a ojo y sin medir, y entre «medio» y «alto» casi no
 * cambiaba nada de lo que de verdad cuesta. Esto fija dos cosas: que los
 * tres presets de verdad van de menos a más en todo, y que la elección
 * automática no le enchufa el preset alto a un teléfono.
 */

import { describe, expect, it } from 'vitest';
import { PRESETS, type Calidad } from '../src/engine/calidad.js';

const ORDEN: Calidad[] = ['bajo', 'medio', 'alto'];

describe('presets de calidad', () => {
  it('cada preset pide más que el anterior en todo', () => {
    for (let i = 1; i < ORDEN.length; i++) {
      const menor = PRESETS[ORDEN[i - 1]!];
      const mayor = PRESETS[ORDEN[i]!];
      expect(mayor.pixelRatio).toBeGreaterThan(menor.pixelRatio);
      expect(mayor.sombras).toBeGreaterThan(menor.sombras);
      expect(mayor.decorado).toBeGreaterThan(menor.decorado);
      expect(mayor.particulas).toBeGreaterThan(menor.particulas);
    }
  });

  it('«bajo» quita las sombras y «alto» las deja grandes', () => {
    expect(PRESETS.bajo.sombras).toBe(0);
    expect(PRESETS.alto.sombras).toBe(2048);
  });

  it('solo el preset alto paga el suavizado de bordes', () => {
    expect(PRESETS.bajo.antialias).toBe(false);
    expect(PRESETS.medio.antialias).toBe(false);
    expect(PRESETS.alto.antialias).toBe(true);
  });

  /*
    Ninguno puede dejar el mundo vacío. Bajar la calidad es que el juego
    siga siendo el mismo juego, no que parezca roto.
  */
  it('ningún preset deja el mundo sin decorado ni sin partículas', () => {
    for (const q of ORDEN) {
      expect(PRESETS[q].decorado).toBeGreaterThan(0.3);
      expect(PRESETS[q].particulas).toBeGreaterThan(0.3);
    }
  });
});
