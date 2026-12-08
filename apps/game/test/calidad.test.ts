/**
 * Tests de los presets de calidad gráfica.
 *
 * Estaban puestos a ojo y sin medir, y entre «medio» y «alto» casi no
 * cambiaba nada de lo que de verdad cuesta. Esto fija dos cosas: que los
 * tres presets de verdad van de menos a más en todo, y que la elección
 * automática no le enchufa el preset alto a un teléfono.
 */

import { describe, expect, it } from 'vitest';
import { PRESETS, calidadRecomendada, type Calidad } from '../src/engine/calidad.js';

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

describe('qué preset le toca a cada aparato', () => {
  it('a un móvil normal no le pone el preset alto', () => {
    expect(calidadRecomendada({ memoria: 4, nucleos: 8, tactil: true })).toBe('medio');
  });

  it('a un móvil corto le pone el bajo', () => {
    expect(calidadRecomendada({ memoria: 2, nucleos: 4, tactil: true })).toBe('bajo');
  });

  it('a un móvil de gama alta sí le deja el alto', () => {
    expect(calidadRecomendada({ memoria: 8, nucleos: 8, tactil: true })).toBe('alto');
  });

  it('un escritorio normal se queda en alto', () => {
    expect(calidadRecomendada({ memoria: 16, nucleos: 12, tactil: false })).toBe('alto');
  });

  /*
    Safari y Firefox no implementan `deviceMemory`, así que lo normal en un
    iPhone es no saber cuánta memoria hay. Sin dato no se puede presumir: un
    móvil se queda en medio, que es el que no deja el juego a tirones.
  */
  it('sin dato de memoria, un móvil se queda en medio', () => {
    expect(calidadRecomendada({ memoria: undefined, nucleos: undefined, tactil: true })).toBe(
      'medio',
    );
  });

  it('una CPU de dos núcleos manda al preset bajo aunque sea un escritorio', () => {
    expect(calidadRecomendada({ memoria: 8, nucleos: 2, tactil: false })).toBe('bajo');
  });
});
