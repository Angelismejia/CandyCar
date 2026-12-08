/**
 * Las estadisticas del perfil las escribe el servidor.
 *
 * Antes las escribia el navegador: habia un evento en el que el cliente
 * mandaba su puesto y sus monedas, y el servidor se lo creia. Este test
 * corre una sala online de verdad —la misma simulacion autoritativa que
 * usa el servidor en produccion— y comprueba que lo que acaba en el perfil
 * sale de ahi y no de lo que diga nadie.
 */

import { describe, expect, it } from 'vitest';
import { PHYSICS_STEP, type InputState, type RaceResultRow } from '@candy-car/shared';
import { RoomRegistry, type Room } from '../src/rooms.js';
import { anotarResultadosEnPerfiles } from '../src/estadisticas.js';

const ACELERANDO: InputState = {
  throttle: 1,
  brake: 0,
  steer: 0,
  drift: false,
  useItem: false,
  nitro: false,
  habilidad: false,
  lookBack: false,
};

/**
 * Corre una sala hasta el final y la devuelve con los resultados puestos.
 *
 * La simulacion se pisa a mano en vez de dejar que `tick()` siga el reloj:
 * `tick()` avanza con el tiempo real, y una carrera de una vuelta tardaria
 * minuto y medio de test. Los pasos son los mismos y del mismo tamano, asi
 * que el resultado tambien.
 */
function correrSala(socketId: string): Room {
  const sala = new RoomRegistry().crear(socketId, 'Angel', 'menta', 0);
  sala.settings = { ...sala.settings, laps: 1, rellenarConBots: true, maxCorredores: 4 };
  sala.fase = 'carrera';
  sala.empezar();
  expect(sala.sim).not.toBeNull();

  const sim = sala.sim!;
  let pasos = 0;
  while (sim.phase !== 'terminada' && pasos < 60 * 60 * 5) {
    for (const j of sala.jugadores.values()) sim.setInput(j.racerId, ACELERANDO, ++j.seq);
    sim.fixedStep(PHYSICS_STEP);
    pasos++;
  }
  expect(sim.phase, 'la carrera no termino en cinco minutos simulados').toBe('terminada');

  // Esto es lo que hace el servidor de verdad: `tick()` ve la simulacion
  // terminada, se queda con SUS resultados y devuelve true.
  expect(sala.tick()).toBe(true);
  expect(sala.resultados).not.toBeNull();
  return sala;
}

describe('estadisticas del servidor', () => {
  it('anota en el perfil el resultado que ha simulado el servidor', () => {
    const sala = correrSala('socket-1');
    const mio = sala.resultados!.find((f: RaceResultRow) => f.kind === 'humano')!;
    expect(mio).toBeDefined();

    const apuntado: { posicion: number; monedas: number; mejorVueltaMs: number | null }[] = [];
    const anotadas = anotarResultadosEnPerfiles(
      sala,
      (socketId) => (socketId === 'socket-1' ? 'cuenta-de-angel' : undefined),
      (_cuenta, datos) => void apuntado.push(datos),
    );

    expect(anotadas).toBe(1);
    expect(apuntado).toHaveLength(1);
    // Lo apuntado es, literalmente, lo que dijo la simulacion.
    expect(apuntado[0]!.posicion).toBe(mio.position);
    expect(apuntado[0]!.monedas).toBe(mio.coins);
    expect(apuntado[0]!.mejorVueltaMs).toBe(mio.bestLapTime);

    // Y es un resultado creible, no un cero ni un hueco: ha dado una vuelta
    // de verdad y ha cogido mentas por el camino.
    expect(mio.position).toBeGreaterThanOrEqual(1);
    expect(mio.bestLapTime).toBeGreaterThan(0);
    expect(mio.coins).toBeGreaterThan(0);
  });

  it('no anota nada de los bots', () => {
    const sala = correrSala('socket-1');
    expect(sala.resultados!.some((f: RaceResultRow) => f.kind === 'bot')).toBe(true);

    const vistos: string[] = [];
    anotarResultadosEnPerfiles(
      sala,
      () => 'cualquier-cuenta',
      (_c, _d) => void vistos.push('x'),
    );
    // Cuatro corredores, un humano.
    expect(vistos).toHaveLength(1);
  });

  it('no anota nada de un humano que juega sin cuenta', () => {
    // Se puede jugar online sin registrarse. Entonces no hay donde apuntar,
    // y eso no es un error: es jugar de invitado.
    const sala = correrSala('socket-1');

    const anotadas = anotarResultadosEnPerfiles(
      sala,
      () => undefined,
      () => {
        throw new Error('no deberia apuntar nada sin cuenta');
      },
    );
    expect(anotadas).toBe(0);
  });

  it('sin resultados no apunta nada', () => {
    // Una sala en el lobby, o una carrera abandonada a medias.
    const anotadas = anotarResultadosEnPerfiles(
      { resultados: null, jugadores: new Map() },
      () => 'cuenta',
      () => {
        throw new Error('no deberia apuntar nada');
      },
    );
    expect(anotadas).toBe(0);
  });
});
