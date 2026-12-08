/**
 * La camara, medida en las pantallas en las que se juega de verdad.
 *
 * Todo lo que se comprueba aqui se mira en grados HORIZONTALES, que es lo
 * que ve el jugador. Three.js pide el angulo vertical y saca el horizontal
 * multiplicando por la proporcion de la pantalla, asi que un numero
 * vertical que esta bien en un monitor puede ser un ojo de pez en un movil
 * tumbado. Dos veces se dio por bueno un angulo mirando solo el vertical, y
 * las dos veces se vio mal en el telefono.
 */

import { describe, expect, it } from 'vitest';
import { createVehicleState } from '@candy-car/physics';
import type { VehicleState } from '@candy-car/shared';
import { ChaseCamera } from '../src/three/camera.js';

const VELOCIDAD_MAXIMA = 34;

/** Las tres pantallas que importan, en pixeles CSS. */
const PANTALLAS = {
  monitor: [1920, 1080],
  tumbado: [844, 390],
  vertical: [390, 844],
} as const;

/** El angulo horizontal que sale de un vertical y una proporcion. */
function horizontal(vertical: number, aspect: number): number {
  return (2 * Math.atan(Math.tan((vertical * Math.PI) / 360) * aspect) * 180) / Math.PI;
}

/**
 * Deja la camara asentada: el angulo y la posicion se mueven con suavizado,
 * asi que un solo fotograma no dice nada. Dos segundos a 60 fps bastan.
 */
function asentar(camara: ChaseCamera, estado: VehicleState): void {
  for (let i = 0; i < 120; i++) camara.update(estado, 1 / 60, VELOCIDAD_MAXIMA);
}

function aTodoGas(): VehicleState {
  const estado = createVehicleState(0, 0, 0, 0);
  estado.speed = VELOCIDAD_MAXIMA;
  estado.boostTime = 1.5;
  return estado;
}

describe('ChaseCamera', () => {
  it('no deforma la imagen en ninguna pantalla, ni a tope con turbo', () => {
    /*
      Se miden las tres y se comprueban de golpe, no una por una dentro de
      un bucle: con el bucle, la primera que fallaba cortaba el test y las
      otras no se llegaban a mirar. El monitor roza el techo de serie (120
      grados sin corregir contra un techo de 118), asi que era justo el que
      tapaba al movil tumbado, que es el que se iba a 129.
    */
    const medido: Record<string, number> = {};
    for (const [nombre, [ancho, alto]] of Object.entries(PANTALLAS)) {
      const camara = new ChaseCamera(ancho / alto);
      camara.resize(ancho, alto);
      asentar(camara, aTodoGas());
      medido[nombre] = horizontal(camara.camera.fov, camara.camera.aspect);
    }

    // 118 es el techo; se deja un grado de margen por el suavizado.
    const pasados = Object.entries(medido)
      .filter(([, g]) => g >= 119)
      .map(([n, g]) => `${n}: ${g.toFixed(0)} grados`);
    expect(pasados, `pantallas que deforman: ${pasados.join('; ')}`).toEqual([]);

    // Y el movil tumbado se comprueba aparte, con nombre, porque es la
    // pantalla en la que se juega y la que trajo el problema.
    expect(medido.tumbado).toBeLessThan(119);
  });

  it('sigue abriendo el angulo con la velocidad en el movil tumbado', () => {
    // El techo no puede quedarse tan bajo que mate la sensacion de
    // velocidad: si a tope se ve igual que parado, el juego se siente
    // muerto. Antes abria 18 grados de mas y deformaba; ahora abre menos,
    // pero abre.
    const [ancho, alto] = PANTALLAS.tumbado;

    const parada = new ChaseCamera(ancho / alto);
    parada.resize(ancho, alto);
    asentar(parada, createVehicleState(0, 0, 0, 0));

    const lanzada = new ChaseCamera(ancho / alto);
    lanzada.resize(ancho, alto);
    asentar(lanzada, aTodoGas());

    expect(lanzada.camera.fov).toBeGreaterThan(parada.camera.fov + 4);
  });

  it('se aleja Y se eleva en una pantalla pequena, no solo se aleja', () => {
    /*
      Alejarse sin subir aplana la vista: la camara se va hacia atras, el
      angulo de picado baja y la pista se ve de canto. El jugador pedia ver
      la pista, no verla desde mas lejos y peor.

      Se compara contra un monitor con la MISMA proporcion para que lo unico
      que cambie sea el tamano de la pantalla.
    */
    const estado = createVehicleState(0, 0, 0, 0);

    const grande = new ChaseCamera(2.164);
    grande.resize(1732, 800);
    asentar(grande, estado);

    const movil = new ChaseCamera(2.164);
    movil.resize(844, 390);
    asentar(movil, estado);

    // Misma proporcion, asi que la correccion por estrechez es cero en las
    // dos y lo que se mide es solo la de pantalla pequena.
    expect(movil.camera.aspect).toBeCloseTo(grande.camera.aspect, 2);

    const distancia = (c: ChaseCamera): number =>
      Math.hypot(c.camera.position.x, c.camera.position.z);

    expect(distancia(movil)).toBeGreaterThan(distancia(grande));
    expect(movil.camera.position.y).toBeGreaterThan(grande.camera.position.y);

    // Y el picado no se aplana: el angulo contra el suelo se mantiene o sube.
    const picado = (c: ChaseCamera): number => Math.atan(c.camera.position.y / distancia(c));
    expect(picado(movil)).toBeGreaterThanOrEqual(picado(grande) - 0.01);
  });

  it('en vertical compensa abriendo el angulo, que es donde hace falta', () => {
    // En vertical la proporcion juega en contra: con 68 verticales se ven
    // 35 grados a lo ancho y el kart tapa la pista. Ahi SI hay que abrir.
    const estado = createVehicleState(0, 0, 0, 0);

    const vertical = new ChaseCamera(390 / 844);
    vertical.resize(390, 844);
    asentar(vertical, estado);

    const tumbado = new ChaseCamera(844 / 390);
    tumbado.resize(844, 390);
    asentar(tumbado, estado);

    expect(vertical.camera.fov).toBeGreaterThan(tumbado.camera.fov);
  });
});
