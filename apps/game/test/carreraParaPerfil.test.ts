/**
 * Que se apunta en el perfil cuando acaba una carrera online.
 *
 * Esto sustituye al test del backend de cuentas que habia en el servidor.
 * Vigila lo mismo —que el palmares sale del resultado oficial y no de lo que
 * diga el jugador— pero sobre el camino que de verdad se recorre hoy, que
 * acaba en Firestore y no en un archivo JSON del servidor.
 */

import { describe, expect, it } from 'vitest';
import type { RaceResultRow } from '@candy-car/shared';
import { carreraParaPerfil } from '../src/net/carreraParaPerfil.js';

function fila(parcial: Partial<RaceResultRow> & { racerId: string }): RaceResultRow {
  return {
    name: 'Alguien',
    kind: 'humano',
    characterId: 'candy',
    position: 1,
    totalTime: 120_000,
    lapTimes: [60_000, 60_000],
    bestLapTime: 60_000,
    coins: 0,
    championshipPoints: 0,
    ...parcial,
  };
}

describe('carrera para el perfil', () => {
  const filas: RaceResultRow[] = [
    fila({ racerId: 'bot-1', kind: 'bot', position: 1, name: 'Lola' }),
    fila({
      racerId: 'j-abc',
      position: 2,
      name: 'Yo',
      characterId: 'luna',
      coins: 12,
      bestLapTime: 41_500,
      totalTime: 131_200,
    }),
    fila({ racerId: 'j-xyz', position: 3, name: 'Otro', coins: 40 }),
  ];

  it('coge la fila del jugador local y no la del que gano', () => {
    const r = carreraParaPerfil(filas, 'j-abc', 'ciudad-neon');
    expect(r).not.toBeNull();
    expect(r!.posicion).toBe(2);
    expect(r!.monedas).toBe(12);
    expect(r!.personaje).toBe('luna');
    expect(r!.mejorVueltaMs).toBe(41_500);
    expect(r!.tiempoMs).toBe(131_200);
    expect(r!.trackId).toBe('ciudad-neon');
  });

  it('cuenta a todos los de la parrilla, bots incluidos', () => {
    // El puesto 2 de tres no vale lo mismo que el puesto 2 de ocho, y para
    // saberlo hace falta cuanta gente corria.
    expect(carreraParaPerfil(filas, 'j-abc', 'ciudad-neon')!.corredores).toBe(3);
  });

  it('no apunta nada si el jugador no sale en los resultados', () => {
    // Pasa de verdad: te caes de la sala antes de que el servidor cierre la
    // carrera y tu fila no llega.
    expect(carreraParaPerfil(filas, 'j-perdido', 'ciudad-neon')).toBeNull();
  });

  it('no apunta nada por un bot', () => {
    expect(carreraParaPerfil(filas, 'bot-1', 'ciudad-neon')).toBeNull();
  });

  it('deja pasar una carrera sin vuelta buena ni tiempo total', () => {
    // Quien abandona termina sin tiempos. La carrera cuenta igual: la ha
    // corrido, y en las estadisticas tiene que sumar una.
    const sinTiempos = [fila({ racerId: 'j-abc', position: 8, totalTime: null, bestLapTime: null, lapTimes: [] })];
    const r = carreraParaPerfil(sinTiempos, 'j-abc', 'volcan-rush');
    expect(r).not.toBeNull();
    expect(r!.tiempoMs).toBeNull();
    expect(r!.mejorVueltaMs).toBeNull();
    expect(r!.posicion).toBe(8);
  });
});
