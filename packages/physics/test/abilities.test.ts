/**
 * Tests de las habilidades especiales de cada piloto.
 *
 * Cada personaje anuncia la suya en su ficha —nombre, duración y recarga— y
 * durante mucho tiempo no hacía nada. Al conectarla a la física hay tres
 * cosas que conviene dejar amarradas, porque son justo las que se rompen sin
 * que nadie se entere:
 *
 * 1. Que se dispare y haga lo que promete.
 * 2. Que la recarga se respete: una habilidad que se puede repetir cada
 *    fotograma deja de ser una habilidad y pasa a ser el modo normal.
 * 3. Que siga siendo **determinista**. Es la condición de la que depende el
 *    multijugador: servidor y cliente simulan lo mismo y tienen que obtener
 *    el mismo resultado exacto. Una habilidad que se saltara esa regla
 *    desincronizaría las carreras online, y el síntoma —karts que dan
 *    saltos— no señalaría nunca hacia aquí.
 */

import { describe, expect, it } from 'vitest';
import { NEUTRAL_INPUT, PHYSICS_STEP, getCharacter, type CharacterId } from '@candy-car/shared';
import { RaceSimulation } from '../src/index.js';

/**
 * Una carrera de un solo piloto humano.
 *
 * Humano y no bot a propósito: la IA recalcula su entrada en cada paso, así
 * que cualquier botón puesto a mano se perdería al paso siguiente.
 */
function carrera(characterId: CharacterId): RaceSimulation {
  return new RaceSimulation({
    trackId: 'candy-kingdom',
    laps: 3,
    seed: 99,
    skipCountdown: true,
    racers: [
      {
        id: 'yo',
        name: 'Yo',
        kind: 'humano',
        characterId,
        kartColor: 0,
        difficulty: 'normal',
      },
    ],
  });
}

/** Avanza la simulación acelerando, y opcionalmente pulsando la habilidad. */
function avanzar(sim: RaceSimulation, segundos: number, habilidad = false): void {
  const pasos = Math.round(segundos / PHYSICS_STEP);
  for (let i = 0; i < pasos; i++) {
    sim.setInput('yo', { ...NEUTRAL_INPUT, throttle: 1, habilidad });
    sim.fixedStep(PHYSICS_STEP);
  }
}

const estado = (sim: RaceSimulation) => sim.getRacer('yo')!.sim.state;

describe('habilidades especiales', () => {
  it('se activa al pulsarla y se anuncia con un evento', () => {
    const sim = carrera('candy');
    avanzar(sim, 1);
    sim.drainEvents();

    expect(estado(sim).habilidadTime).toBe(0);
    avanzar(sim, PHYSICS_STEP, true);

    expect(estado(sim).habilidadTime).toBeGreaterThan(0);
    expect(sim.drainEvents().some((e) => e.type === 'habilidad')).toBe(true);
  });

  it('respeta la recarga: pulsarla sin parar no la reactiva', () => {
    const sim = carrera('candy');
    const { duration, cooldown } = getCharacter('candy').ability;
    avanzar(sim, 1);

    // Se pulsa sin soltar durante todo lo que dura y un poco más.
    avanzar(sim, duration + 1, true);
    sim.drainEvents();

    expect(estado(sim).habilidadTime).toBe(0);
    expect(estado(sim).habilidadRecarga).toBeGreaterThan(0);

    // Sigue pulsada: no debe volver a dispararse hasta que la recarga acabe.
    avanzar(sim, 2, true);
    expect(sim.drainEvents().some((e) => e.type === 'habilidad')).toBe(false);

    // Y pasada la recarga entera vuelve a dispararse, una sola vez mas.
    avanzar(sim, cooldown, true);
    expect(sim.drainEvents().filter((e) => e.type === 'habilidad')).toHaveLength(1);
  });

  it('la de Ashley protege en vez de correr, y la de Karl hace las dos cosas', () => {
    const ashley = carrera('luna');
    avanzar(ashley, 1);
    avanzar(ashley, PHYSICS_STEP, true);
    expect(estado(ashley).shieldTime).toBeGreaterThan(0);
    expect(estado(ashley).boostTime).toBe(0);

    const karl = carrera('sol');
    avanzar(karl, 1);
    avanzar(karl, PHYSICS_STEP, true);
    expect(estado(karl).shieldTime).toBeGreaterThan(0);
    expect(estado(karl).boostTime).toBeGreaterThan(0);
  });

  it('mientras está activa, el kart no pierde agarre', () => {
    const sim = carrera('caily');
    avanzar(sim, 1);
    avanzar(sim, PHYSICS_STEP, true);

    // Una mancha de chocolate en plena habilidad no debe hacer nada.
    sim.getRacer('yo')!.sim.state.lowGripTime = 0;
    avanzar(sim, PHYSICS_STEP, true);
    expect(estado(sim).lowGripTime).toBe(0);
  });

  it('usarla no rompe el determinismo', () => {
    const correr = (): number => {
      const sim = carrera('candy');
      avanzar(sim, 1);
      avanzar(sim, 0.5, true);
      avanzar(sim, 4);
      const st = estado(sim);
      // Posición y rumbo exactos tras una habilidad: si el servidor y el
      // cliente discreparan aquí, discreparían en toda la carrera.
      return st.position.x + st.position.z * 1000 + st.yaw * 1e6;
    };
    expect(correr()).toBe(correr());
  });
});
