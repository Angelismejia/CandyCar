/**
 * Tests del volante por sensores.
 *
 * Esta es la parte del proyecto donde mas facil es equivocarse sin notarlo:
 * un signo cambiado y el telefono gira al reves, una zona muerta mal aplicada
 * y el kart tiembla parado. Como la matematica esta separada del DOM, se puede
 * comprobar entera sin navegador ni telefono.
 */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STEERING_SETTINGS,
  SteeringTracker,
  angleToSteer,
  normalizeDeg,
  quaternionFromDeviceOrientation,
  rollFromOrientation,
} from '../src/index.js';

describe('angleToSteer', () => {
  const base = { ...DEFAULT_STEERING_SETTINGS };

  it('dentro de la zona muerta el volante esta a cero', () => {
    expect(angleToSteer(0, base)).toBe(0);
    expect(angleToSteer(2.9, base)).toBe(0);
    expect(angleToSteer(-2.9, base)).toBe(0);
  });

  it('justo al salir de la zona muerta el valor arranca desde cero, sin saltos', () => {
    const justoFuera = angleToSteer(base.deadzoneDeg + 0.01, base);
    expect(justoFuera).toBeGreaterThan(0);
    expect(justoFuera).toBeLessThan(0.01);
  });

  it('al angulo maximo da el tope, y mas alla no se pasa', () => {
    expect(angleToSteer(base.maxAngleDeg, base)).toBeCloseTo(1, 5);
    expect(angleToSteer(120, base)).toBe(1);
    expect(angleToSteer(-120, base)).toBe(-1);
  });

  it('es simetrico', () => {
    expect(angleToSteer(20, base)).toBeCloseTo(-angleToSteer(-20, base), 10);
  });

  it('la sensibilidad escala pero nunca se sale del rango', () => {
    const sensible = { ...base, sensitivity: 2 };
    expect(angleToSteer(12, sensible)).toBeGreaterThan(angleToSteer(12, base));
    expect(angleToSteer(40, sensible)).toBeLessThanOrEqual(1);
  });

  it('invertir cambia el sentido', () => {
    const invertido = { ...base, invert: true };
    expect(angleToSteer(30, invertido)).toBeCloseTo(-angleToSteer(30, base), 10);
  });

  it('un angulo maximo mas pequeno hace el volante mas agresivo', () => {
    const corto = { ...base, maxAngleDeg: 20 };
    expect(angleToSteer(15, corto)).toBeGreaterThan(angleToSteer(15, base));
  });
});

describe('normalizeDeg', () => {
  it('lleva cualquier angulo al rango (-180, 180]', () => {
    expect(normalizeDeg(0)).toBe(0);
    expect(normalizeDeg(190)).toBeCloseTo(-170, 10);
    expect(normalizeDeg(-190)).toBeCloseTo(170, 10);
    expect(normalizeDeg(540)).toBeCloseTo(180, 10);
  });
});

describe('cuaternion de orientacion', () => {
  it('sin rotacion devuelve el cuaternion identidad', () => {
    const q = quaternionFromDeviceOrientation(0, 0, 0);
    expect(q.x).toBeCloseTo(0, 10);
    expect(q.y).toBeCloseTo(0, 10);
    expect(q.z).toBeCloseTo(0, 10);
    expect(q.w).toBeCloseTo(1, 10);
  });

  it('siempre sale unitario', () => {
    for (const [a, b, g] of [
      [0, 0, 0],
      [45, 30, -60],
      [180, -90, 90],
      [300, 12, 170],
    ]) {
      const q = quaternionFromDeviceOrientation(a!, b!, g!);
      const norma = Math.hypot(q.x, q.y, q.z, q.w);
      expect(norma).toBeCloseTo(1, 10);
    }
  });
});

describe('rollFromOrientation', () => {
  /**
   * Como se sujeta el telefono para que esto funcione.
   *
   * El volante se mide a partir de HACIA DONDE CAE LA GRAVEDAD vista desde el
   * telefono. Eso tiene una consecuencia fisica inevitable: si el movil esta
   * tumbado boca arriba, la gravedad cae perpendicular a la pantalla y girarlo
   * sobre la mesa no cambia nada. No es un fallo, es que un acelerometro no
   * puede medir giros alrededor de la vertical.
   *
   * En la postura real de juego (apaisado, pantalla hacia ti, como un volante)
   * la respuesta es lineal y de 1 a 1, que es justo lo que queremos.
   *
   * En la convencion del navegador, apaisado = gamma de -90 (giro a la
   * izquierda) o +90 (giro a la derecha), y el gesto del volante mueve beta.
   */

  const APAISADO_IZQ = { gamma: -90, pantalla: 90 };
  const APAISADO_DER = { gamma: 90, pantalla: 270 };

  it('en apaisado y centrado, el volante marca cero', () => {
    expect(rollFromOrientation(0, 0, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla)).toBeCloseTo(0, 6);
    expect(
      Math.abs(rollFromOrientation(0, 0, APAISADO_DER.gamma, APAISADO_DER.pantalla)),
    ).toBeCloseTo(0, 6);
  });

  it('en apaisado, girar el telefono da una respuesta lineal de 1 a 1', () => {
    for (const grados of [10, 20, 30, 45]) {
      const medido = rollFromOrientation(0, grados, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla);
      expect(Math.abs(medido)).toBeCloseTo(grados, 4);
    }
  });

  it('girar al otro lado invierte el signo', () => {
    const derecha = rollFromOrientation(0, 25, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla);
    const izquierda = rollFromOrientation(0, -25, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla);
    expect(Math.sign(derecha)).toBe(-Math.sign(izquierda));
    expect(Math.abs(derecha)).toBeCloseTo(Math.abs(izquierda), 6);
  });

  /**
   * Esto es lo que evita el fallo clasico: sujetar el movil al reves (apaisado
   * derecho en vez de izquierdo) debe conducir igual, no al reves. El mismo
   * gesto fisico equivale a beta con signo opuesto porque el aparato esta
   * girado 180 grados, y la correccion por `screen.orientation.angle` lo
   * compensa.
   */
  it('se conduce igual sujetando el telefono del otro lado', () => {
    for (const grados of [12, 28, 40]) {
      const izq = rollFromOrientation(0, grados, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla);
      const der = rollFromOrientation(0, -grados, APAISADO_DER.gamma, APAISADO_DER.pantalla);
      expect(der).toBeCloseTo(izq, 4);
    }
  });

  it('no da saltos al recorrer todo el rango de giro', () => {
    let anterior = rollFromOrientation(0, -70, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla);
    for (let beta = -69; beta <= 70; beta += 1) {
      const actual = rollFromOrientation(0, beta, APAISADO_IZQ.gamma, APAISADO_IZQ.pantalla);
      expect(Math.abs(normalizeDeg(actual - anterior))).toBeLessThan(5);
      anterior = actual;
    }
  });

  it('con el telefono plano sobre la mesa no hay senal de volante (limitacion fisica)', () => {
    // Documentado a proposito: por eso el mando avisa de ponerlo en horizontal.
    expect(Math.abs(rollFromOrientation(0, 0, 0))).toBeCloseTo(0, 6);
    expect(Math.abs(rollFromOrientation(90, 0, 0))).toBeCloseTo(0, 6);
    expect(Math.abs(rollFromOrientation(180, 0, 0))).toBeCloseTo(0, 6);
  });
});

describe('SteeringTracker', () => {
  it('calibrar pone a cero la postura actual, aunque no sea recta', () => {
    const t = new SteeringTracker();
    // El jugador sujeta el movil algo torcido (beta 15) y pulsa Centrar.
    expect(Math.abs(t.read(0, 15, -90, 90))).toBeGreaterThan(5);
    t.calibrate();
    expect(Math.abs(t.read(0, 15, -90, 90))).toBeCloseTo(0, 6);
  });

  it('tras calibrar, el angulo es relativo a ese centro', () => {
    const t = new SteeringTracker();
    t.read(0, 15, -90, 90);
    t.calibrate();
    // 20 grados mas alla del centro que acaba de fijar.
    const girado = t.read(0, 35, -90, 90);
    expect(Math.abs(girado)).toBeCloseTo(20, 3);
  });

  it('el suavizado se acerca al objetivo sin pasarse', () => {
    const t = new SteeringTracker();
    let v = 0;
    for (let i = 0; i < 40; i++) v = t.smooth(1, 0.35, 1 / 30);
    expect(v).toBeGreaterThan(0.9);
    expect(v).toBeLessThanOrEqual(1);
  });

  it('sin suavizado el valor es inmediato', () => {
    const t = new SteeringTracker();
    expect(t.smooth(0.8, 0, 1 / 30)).toBeCloseTo(0.8, 6);
  });

  it('el suavizado no depende del ritmo de muestreo', () => {
    // Mismo tiempo total, distinto numero de pasos: resultado parecido.
    const lento = new SteeringTracker();
    let a = 0;
    for (let i = 0; i < 15; i++) a = lento.smooth(1, 0.35, 1 / 15);

    const rapido = new SteeringTracker();
    let b = 0;
    for (let i = 0; i < 60; i++) b = rapido.smooth(1, 0.35, 1 / 60);

    expect(Math.abs(a - b)).toBeLessThan(0.05);
  });
});
