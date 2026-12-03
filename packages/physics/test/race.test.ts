/**
 * Tests de la simulacion.
 *
 * Son tests "sin navegador": la simulacion no depende de Three.js ni del DOM,
 * asi que se puede correr una carrera entera en milisegundos y comprobar que
 * las vueltas se cuentan bien. Esto es lo que permite verificar el juego de
 * verdad en vez de mirar capturas de pantalla.
 */

import { describe, expect, it } from 'vitest';
import {
  CANDY_KINGDOM,
  NEUTRAL_INPUT,
  PHYSICS_STEP,
  RUTA_GALAXIA,
  TRACKS,
  TrackGeometry,
  getTrackGeometry,
  type InputState,
} from '@candy-car/shared';
import {
  RaceSimulation,
  lanzarPlaneador,
  createVehicleSim,
  stepVehicle,
  tuningFromStats,
  updatePositions,
} from '../src/index.js';

const DEFAULT_STATS = { speed: 5, acceleration: 5, handling: 5, drift: 5, defense: 5 };

function input(patch: Partial<InputState> = {}): InputState {
  return { ...NEUTRAL_INPUT, ...patch };
}

/**
 * Pista de pruebas: un circulo enorme y muy ancho.
 *
 * Hace falta porque los circuitos reales giran: si sueltas un kart en el centro
 * de la pista y aceleras sin tocar el volante, en pocos segundos te sales por
 * fuera de la curva y el limite de velocidad de fuera de pista ensucia la
 * medida. Con radio 4 km y 200 m de ancho, ir recto equivale a ir por el centro
 * durante mucho mas tiempo del que dura cualquiera de estos tests.
 */
const PISTA_RECTA: typeof CANDY_KINGDOM = {
  ...CANDY_KINGDOM,
  id: 'candy-kingdom',
  roadWidth: 200,
  surfaceGrip: 1,
  controlPoints: Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return { x: Math.cos(a) * 4000, y: 0, z: Math.sin(a) * 4000 };
  }),
};

/** Construida a mano (no por el cache) porque comparte id con el Reino de Caramelo. */
function pistaRecta(): TrackGeometry {
  return new TrackGeometry(PISTA_RECTA);
}

describe('geometria de pista', () => {
  it('todas las pistas se construyen y se cierran sobre si mismas', () => {
    for (const def of TRACKS) {
      const track = getTrackGeometry(def);
      expect(track.length).toBeGreaterThan(500);
      expect(track.samples.length).toBeGreaterThan(100);
      // El ultimo punto tiene que estar cerca del primero: es un circuito.
      const first = track.samples[0]!.position;
      const last = track.samples[track.samples.length - 1]!.position;
      const gap = Math.hypot(first.x - last.x, first.z - last.z);
      expect(gap).toBeLessThan(40);
    }
  });

  it('proyecta un punto del centro de la pista con desplazamiento lateral cero', () => {
    const track = getTrackGeometry(CANDY_KINGDOM);
    for (const t of [0, 0.17, 0.5, 0.83]) {
      const sample = track.sampleAtT(t);
      const proj = track.project(sample.position.x, sample.position.z);
      expect(Math.abs(proj.lateral)).toBeLessThan(1.5);
      expect(proj.offRoad).toBe(false);
    }
  });

  it('detecta que estas fuera de la pista', () => {
    const track = getTrackGeometry(CANDY_KINGDOM);
    const sample = track.sampleAtT(0.3);
    const far = track.halfWidth + 12;
    const proj = track.project(
      sample.position.x + sample.right.x * far,
      sample.position.z + sample.right.z * far,
    );
    expect(proj.offRoad).toBe(true);
    expect(proj.lateral).toBeGreaterThan(track.halfWidth);
  });

  it('la parrilla de salida coloca a todos sobre el asfalto y mirando bien', () => {
    const track = getTrackGeometry(CANDY_KINGDOM);
    const grid = track.startGrid(8);
    expect(grid).toHaveLength(8);
    for (const slot of grid) {
      const proj = track.project(slot.position.x, slot.position.z);
      expect(proj.offRoad).toBe(false);
      // Mira en la direccion de la pista.
      expect(Math.cos(slot.yaw - proj.yaw)).toBeGreaterThan(0.9);
    }
  });

  it('los checkpoints estan repartidos por toda la vuelta', () => {
    const track = getTrackGeometry(CANDY_KINGDOM);
    expect(track.checkpointDistances).toHaveLength(CANDY_KINGDOM.checkpointCount);
    expect(track.checkpointDistances[0]).toBe(0);
    for (let i = 1; i < track.checkpointDistances.length; i++) {
      expect(track.checkpointDistances[i]!).toBeGreaterThan(track.checkpointDistances[i - 1]!);
    }
  });
});

describe('fisica del kart', () => {
  it('acelera, alcanza velocidad punta y no la supera', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);

    for (let i = 0; i < 60 * 15; i++) {
      stepVehicle(sim, input({ throttle: 1 }), {
        track,
        def: PISTA_RECTA,
        tuning,
        dt: PHYSICS_STEP,
      });
    }

    expect(sim.state.speed).toBeGreaterThan(tuning.maxSpeed * 0.7);
    expect(sim.state.speed).toBeLessThanOrEqual(tuning.maxSpeed + 3);
  });

  it('frena hasta parar', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };

    for (let i = 0; i < 300; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    const topSpeed = sim.state.speed;
    expect(topSpeed).toBeGreaterThan(20);

    for (let i = 0; i < 300; i++) stepVehicle(sim, input({ brake: 1 }), ctx);
    // Con el freno mantenido acaba yendo marcha atras, nunca hacia adelante.
    expect(sim.state.speed).toBeLessThan(0.1);
    expect(sim.state.speed).toBeGreaterThanOrEqual(-tuning.maxReverseSpeed - 0.1);
  });

  it('girar cambia el rumbo solo si el kart se mueve', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };

    const yawParado = sim.state.yaw;
    for (let i = 0; i < 120; i++) stepVehicle(sim, input({ steer: 1 }), ctx);
    expect(Math.abs(sim.state.yaw - yawParado)).toBeLessThan(0.01);

    for (let i = 0; i < 180; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    const yawAntes = sim.state.yaw;
    for (let i = 0; i < 60; i++) stepVehicle(sim, input({ throttle: 1, steer: 1 }), ctx);
    expect(Math.abs(sim.state.yaw - yawAntes)).toBeGreaterThan(0.15);
  });

  it('girar a la derecha mueve el kart hacia su derecha (y no al reves)', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };

    // Vector "derecha del piloto" = adelante x arriba, en un sistema a
    // derechas con Y hacia arriba. Con adelante = (sin yaw, 0, cos yaw),
    // sale (-cos yaw, 0, sin yaw).
    const yaw0 = start.yaw;
    const derechaX = -Math.cos(yaw0);
    const derechaZ = Math.sin(yaw0);

    const correr = (steer: number): number => {
      const sim = createVehicleSim(
        track,
        start.position.x,
        start.position.y,
        start.position.z,
        yaw0,
      );
      for (let i = 0; i < 180; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
      for (let i = 0; i < 180; i++) stepVehicle(sim, input({ throttle: 1, steer }), ctx);
      const dx = sim.state.position.x - start.position.x;
      const dz = sim.state.position.z - start.position.z;
      return dx * derechaX + dz * derechaZ;
    };

    expect(correr(1)).toBeGreaterThan(5); // derecha -> desplazamiento a la derecha
    expect(correr(-1)).toBeLessThan(-5); // izquierda -> a la izquierda
  });

  it('derrapar carga el mini-turbo y al soltar da impulso', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };

    for (let i = 0; i < 240; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    for (let i = 0; i < 120; i++) {
      stepVehicle(sim, input({ throttle: 1, steer: 0.9, drift: true }), ctx);
    }
    expect(sim.state.drifting).toBe(true);
    expect(sim.state.driftCharge).toBeGreaterThan(0.5);

    stepVehicle(sim, input({ throttle: 1, steer: 0.9 }), ctx);
    expect(sim.state.drifting).toBe(false);
    expect(sim.state.boostTime).toBeGreaterThan(0);
    expect(sim.justBoosted).toBe(true);
  });

  it('fuera de pista la velocidad punta baja', () => {
    const track = getTrackGeometry(CANDY_KINGDOM);
    const tuning = tuningFromStats(DEFAULT_STATS);
    const sample = track.sampleAtT(0.25);
    const off = track.halfWidth + 4;
    const sim = createVehicleSim(
      track,
      sample.position.x + sample.right.x * off,
      sample.position.y,
      sample.position.z + sample.right.z * off,
      sample.yaw,
    );
    const ctx = { track, def: CANDY_KINGDOM, tuning, dt: PHYSICS_STEP };
    for (let i = 0; i < 60 * 8; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    expect(sim.state.offRoad).toBe(true);
    expect(sim.state.speed).toBeLessThan(tuning.maxSpeed * CANDY_KINGDOM.offRoadSpeedFactor + 3);
  });

  it('el muro impide alejarse indefinidamente de la pista', () => {
    const track = getTrackGeometry(RUTA_GALAXIA);
    const tuning = tuningFromStats(DEFAULT_STATS);
    const sample = track.sampleAtT(0.4);
    // Apuntando perpendicular a la pista, hacia fuera.
    const sim = createVehicleSim(
      track,
      sample.position.x,
      sample.position.y,
      sample.position.z,
      sample.yaw + Math.PI / 2,
    );
    const ctx = { track, def: RUTA_GALAXIA, tuning, dt: PHYSICS_STEP };
    for (let i = 0; i < 60 * 12; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    expect(Math.abs(sim.projection.lateral)).toBeLessThan(track.halfWidth + 11);
  });
});

describe('carrera completa', () => {
  it('los bots completan las vueltas y la carrera termina', () => {
    const sim = new RaceSimulation({
      trackId: 'candy-kingdom',
      laps: 2,
      racers: [
        {
          id: 'bot-1',
          name: 'Lola',
          kind: 'bot',
          characterId: 'candy',
          kartColor: 0,
          difficulty: 'dificil',
        },
        {
          id: 'bot-2',
          name: 'Rafa',
          kind: 'bot',
          characterId: 'andy',
          kartColor: 1,
          difficulty: 'normal',
        },
      ],
    });

    // Simulamos hasta 5 minutos de carrera a paso fijo.
    const maxSteps = 60 * 60 * 5;
    let steps = 0;
    while (sim.phase !== 'terminada' && steps < maxSteps) {
      sim.fixedStep(PHYSICS_STEP);
      steps++;
    }

    expect(sim.phase).toBe('terminada');
    for (const racer of sim.racers) {
      expect(racer.progress.finished).toBe(true);
      expect(racer.progress.lapTimes).toHaveLength(2);
      expect(racer.progress.bestLapTime).toBeGreaterThan(0);
    }

    const results = sim.results();
    expect(results[0]!.position).toBe(1);
    expect(results[1]!.position).toBe(2);
    // El primero tiene que haber llegado antes que el segundo.
    expect(results[0]!.totalTime!).toBeLessThanOrEqual(results[1]!.totalTime!);
  }, 30000);

  it('un bot experto es mas rapido que uno facil en la misma pista', () => {
    const sim = new RaceSimulation({
      trackId: 'candy-kingdom',
      laps: 1,
      racers: [
        {
          id: 'experto',
          name: 'Experto',
          kind: 'bot',
          characterId: 'candy',
          kartColor: 0,
          difficulty: 'experto',
        },
        {
          id: 'facil',
          name: 'Fácil',
          kind: 'bot',
          characterId: 'candy',
          kartColor: 1,
          difficulty: 'facil',
        },
      ],
    });

    let steps = 0;
    while (sim.phase !== 'terminada' && steps < 60 * 60 * 5) {
      sim.fixedStep(PHYSICS_STEP);
      steps++;
    }

    const experto = sim.getRacer('experto')!;
    const facil = sim.getRacer('facil')!;
    expect(experto.progress.finishTime!).toBeLessThan(facil.progress.finishTime!);
  }, 30000);

  it('no cuenta vuelta si cruzas la meta marcha atras', () => {
    const sim = new RaceSimulation({
      trackId: 'candy-kingdom',
      laps: 3,
      skipCountdown: true,
      racers: [
        {
          id: 'tramposo',
          name: 'Tramposo',
          kind: 'humano',
          characterId: 'candy',
          kartColor: 0,
          difficulty: 'normal',
        },
      ],
    });

    const racer = sim.getRacer('tramposo')!;
    // Da marcha atras cruzando la linea de meta una y otra vez.
    for (let i = 0; i < 60 * 25; i++) {
      sim.setInput('tramposo', input({ brake: 1 }));
      sim.fixedStep(PHYSICS_STEP);
    }

    expect(racer.progress.lap).toBe(1);
    expect(racer.progress.lapTimes).toHaveLength(0);
    expect(racer.progress.finished).toBe(false);
  }, 20000);

  it('ordena las posiciones por distancia recorrida', () => {
    const racers = [
      { progress: { totalDistance: 100, finished: false, position: 0 } },
      { progress: { totalDistance: 500, finished: false, position: 0 } },
      { progress: { totalDistance: 300, finished: false, position: 0 } },
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    updatePositions(racers as any);
    expect(racers[1]!.progress.position).toBe(1);
    expect(racers[2]!.progress.position).toBe(2);
    expect(racers[0]!.progress.position).toBe(3);
  });

  it('la simulacion es determinista: dos carreras iguales dan el mismo resultado', () => {
    const run = (): number => {
      const sim = new RaceSimulation({
        trackId: 'ciudad-neon',
        laps: 1,
        seed: 42,
        racers: [
          {
            id: 'bot-1',
            name: 'A',
            kind: 'bot',
            characterId: 'mandy',
            kartColor: 0,
            difficulty: 'normal',
          },
        ],
      });
      for (let i = 0; i < 60 * 60 * 3 && sim.phase !== 'terminada'; i++) {
        sim.fixedStep(PHYSICS_STEP);
      }
      return sim.getRacer('bot-1')!.progress.finishTime ?? -1;
    };

    const a = run();
    const b = run();
    expect(a).toBeGreaterThan(0);
    expect(a).toBe(b);
  }, 30000);
});

describe('TrackGeometry: utilidades', () => {
  it('signedDistanceDelta coge siempre el camino corto', () => {
    const track = new TrackGeometry(CANDY_KINGDOM);
    const L = track.length;
    expect(track.signedDistanceDelta(10, 20)).toBeCloseTo(10, 5);
    // De casi el final a casi el principio: el camino corto es hacia adelante.
    expect(track.signedDistanceDelta(L - 5, 5)).toBeCloseTo(10, 5);
    expect(track.signedDistanceDelta(5, L - 5)).toBeCloseTo(-10, 5);
  });
});


describe('planeador', () => {
  it('lanzarPlaneador despega el kart y despliega el ala', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);

    expect(sim.state.gliding).toBe(false);
    lanzarPlaneador(sim, 12);
    expect(sim.state.gliding).toBe(true);
    expect(sim.state.airborne).toBe(true);
    expect(sim.state.velocity.y).toBeGreaterThan(10);
  });

  /**
   * La prueba que de verdad importa: planear tiene que hacer que caigas más
   * despacio. Si no, el ala sería decorativa.
   */
  it('planeando se cae mucho más despacio que sin planear', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };

    const caida = (conPlaneador: boolean): number => {
      const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);
      for (let i = 0; i < 120; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
      // Lo subimos a mano para medir solo el descenso.
      sim.state.position.y += 40;
      sim.state.airborne = true;
      sim.state.velocity.y = 0;
      sim.state.gliding = conPlaneador;
      const alturaInicial = sim.state.position.y;
      for (let i = 0; i < 60; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
      return alturaInicial - sim.state.position.y;
    };

    const sinAla = caida(false);
    const conAla = caida(true);
    expect(conAla).toBeLessThan(sinAla * 0.5);
  });

  it('planeando se conserva casi toda la velocidad', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);

    for (let i = 0; i < 300; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    sim.state.position.y += 40;
    sim.state.airborne = true;
    sim.state.gliding = true;
    const antes = sim.state.speed;

    for (let i = 0; i < 60; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    expect(sim.state.speed).toBeGreaterThan(antes * 0.95);
  });

  it('al aterrizar se pliega el ala y se premia con un empujón', () => {
    const track = pistaRecta();
    const tuning = tuningFromStats(DEFAULT_STATS);
    const start = track.sampleAtDistance(0);
    const ctx = { track, def: PISTA_RECTA, tuning, dt: PHYSICS_STEP };
    const sim = createVehicleSim(track, start.position.x, start.position.y, start.position.z, start.yaw);

    for (let i = 0; i < 180; i++) stepVehicle(sim, input({ throttle: 1 }), ctx);
    sim.state.position.y += 6;
    sim.state.airborne = true;
    sim.state.gliding = true;
    sim.state.boostTime = 0;

    for (let i = 0; i < 400 && sim.state.gliding; i++) {
      stepVehicle(sim, input({ throttle: 1 }), ctx);
    }

    expect(sim.state.gliding).toBe(false);
    expect(sim.state.airborne).toBe(false);
    expect(sim.state.boostTime).toBeGreaterThan(0.1);
  });

  it('los bots despegan en las rampas de los seis mundos', () => {
    for (const def of TRACKS) {
      expect(def.glidePads.length).toBeGreaterThan(0);
    }

    const sim = new RaceSimulation({
      trackId: 'volcan-rush',
      laps: 1,
      seed: 31,
      racers: [
        {
          id: 'bot-1',
          name: 'Bot',
          kind: 'bot',
          characterId: 'candy',
          kartColor: 0,
          difficulty: 'dificil',
        },
      ],
    });

    let despegues = 0;
    for (let i = 0; i < 60 * 70 && sim.phase !== 'terminada'; i++) {
      sim.fixedStep(PHYSICS_STEP);
      for (const ev of sim.drainEvents()) if (ev.type === 'planeador') despegues++;
    }
    expect(despegues).toBeGreaterThan(0);
  }, 30000);
});
