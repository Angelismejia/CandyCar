/**
 * Camaras de carrera.
 *
 * La camara de persecucion es la que mas trabajo tiene: si la pegas rigida
 * detras del kart, el juego marea; si la sueltas demasiado, pierdes la
 * sensacion de control. La receta de aqui es:
 *
 *   1. Calcular una posicion ideal detras del kart.
 *   2. Acercarse a ella con suavizado exponencial (independiente del framerate).
 *   3. Mirar a un punto POR DELANTE del kart, no al kart.
 *   4. Abrir el angulo de vision con la velocidad.
 *   5. Mientras derrapas, inclinarse hacia el lado del derrape.
 */

import * as THREE from 'three';
import { clamp, damp, type VehicleState } from '@candy-car/shared';

export type CameraMode = 'persecucion' | 'cabina' | 'cinematica' | 'espectador';

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  persecucion: 'Persecución',
  cabina: 'Cabina',
  cinematica: 'Cinemática',
  espectador: 'Espectador',
};

export const CAMERA_MODE_ORDER: CameraMode[] = [
  'persecucion',
  'cabina',
  'cinematica',
  'espectador',
];

const BASE_FOV = 68;

/**
 * Techo del angulo de vision HORIZONTAL, en grados.
 *
 * Three.js pide el angulo vertical y saca el horizontal multiplicando por
 * la proporcion de la pantalla. Eso significa que el mismo numero da vistas
 * completamente distintas segun el aparato, y el que se mira al jugar es el
 * horizontal:
 *
 *     proporcion      vertical 68      vertical 88 (a tope + turbo)
 *     monitor 16:9    100 grados       120 grados
 *     movil tumbado   111 grados       129 grados
 *     movil vertical   35 grados        48 grados
 *
 * 129 grados es un ojo de pez. A esa apertura los karts que no estan en el
 * centro salen estirados a los lados, el suelo se abre como un abanico y el
 * horizonte se va del encuadre. Es lo que se veia jugando en horizontal, y
 * no se arreglaba tocando el angulo vertical porque el problema no estaba
 * ahi: estaba en que 88 vertical significa una cosa en un monitor y otra en
 * un movil tumbado.
 *
 * 118 esta elegido para que corte donde molesta y no donde no:
 *
 *   - Monitor 16:9: a tope pasa de 120 a 118. Practicamente nada; el
 *     zoom-hacia-fuera que da sensacion de velocidad se queda entero.
 *   - Movil tumbado: a tope pasa de 129 a 118, o sea de 88 verticales a 75.
 *     Sigue abriendose con la velocidad —de 68 a 75— pero ya no deforma.
 *   - Movil vertical: no llega ni de lejos al techo, no le afecta.
 */
const MAX_HFOV = 118;

/** El angulo vertical que da como maximo `MAX_HFOV` a lo ancho. */
function techoVertical(aspect: number): number {
  const mitad = Math.atan(Math.tan((MAX_HFOV * Math.PI) / 360) / Math.max(aspect, 0.01));
  return (mitad * 360) / Math.PI;
}

export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  mode: CameraMode = 'persecucion';

  private position = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private initialised = false;
  private shake = 0;
  private orbitAngle = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.3, 3000);
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
    this.initialised = false;
  }

  cycleMode(): CameraMode {
    const i = CAMERA_MODE_ORDER.indexOf(this.mode);
    this.setMode(CAMERA_MODE_ORDER[(i + 1) % CAMERA_MODE_ORDER.length]!);
    return this.mode;
  }

  /** Sacude la camara: choques, aterrizajes fuertes. */
  addShake(amount: number): void {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  /**
   * Cuanto hay que alejarse para que se vea la pista. 0 = nada, 1 = todo.
   *
   * Hay dos motivos distintos para alejarse, y el primero solo cubria uno:
   *
   * **La pantalla es estrecha.** El angulo de vision de una camara en
   * perspectiva es VERTICAL: el horizontal sale de multiplicarlo por la
   * proporcion. En un movil en vertical, 390x844, esa proporcion es 0,46, o
   * sea que lo que se ve a lo ancho se queda en la mitad larga y el kart
   * acaba tapando la pista.
   *
   * **La pantalla es pequena.** Este es el que faltaba, y es el que se nota
   * jugando de verdad. Un movil tumbado tiene proporcion 2,16 —de sobra— y
   * aun asi el kart se ve encima: ocupa la misma fraccion de pantalla que en
   * un monitor, solo que la pantalla mide seis pulgadas en vez de veinticuatro,
   * y encima los controles tactiles se comen la franja de abajo. Mirando solo
   * la proporcion, en horizontal la correccion valia exactamente cero.
   *
   * Se mide por el lado menor de la vista en pixeles CSS, no por la
   * orientacion, y asi tambien cubre la pantalla partida del modo fiesta,
   * donde cada jugador se queda con media pantalla.
   *
   * Se corrige alejando y subiendo la camara y abriendo el angulo: es mirar
   * la pista desde mas lejos y mas desde arriba.
   */
  private estrecha = 0;
  private pequena = 0;

  resize(ancho: number, alto: number): void {
    const aspect = ancho / Math.max(alto, 1);
    this.camera.aspect = aspect;

    // De 0 a 1 entre una pantalla normal (1,5 de proporcion) y uno vertical.
    const estrecha = clamp((1.5 - aspect) / 0.9, 0, 1);
    // De 0 a 1 entre una vista de 560 px de lado corto y una de 340.
    // 560 deja fuera cualquier monitor y tambien el portatil mas bajito;
    // un movil tumbado da 390 y entra con 0,77.
    const pequena = clamp((560 - Math.min(ancho, alto)) / 220, 0, 1);

    /*
      Se guardan por separado, y NO se mezclan en un solo numero.

      Mezclarlos fue un error que se vio en cuanto alguien lo miro en un
      telefono de verdad. Son dos problemas distintos y piden cosas
      distintas:

      - Pantalla estrecha (vertical): falta campo a lo ancho. Se arregla
        abriendo el angulo, porque el horizontal sale del vertical por la
        proporcion y ahi la proporcion juega en contra.

      - Pantalla pequena (horizontal de movil): campo sobra, lo que falta
        es tamano. Se arregla alejando la camara, y abriendo el angulo se
        EMPEORA: con proporcion 2,16 un angulo vertical de 75 grados da
        118 horizontales, y a esa apertura los karts de los lados salen
        estirados y el suelo se come el encuadre.

      Con un solo numero, la correccion pensada para vertical se aplicaba
      tal cual en horizontal. De ahi el angulo imposible.
    */
    this.estrecha = estrecha;
    this.pequena = pequena;
    this.camera.updateProjectionMatrix();
  }

  update(state: VehicleState, dt: number, maxSpeed: number): void {
    const speedRatio = clamp(Math.abs(state.speed) / maxSpeed, 0, 1.3);
    const pos = state.position;

    const fwd = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
    const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

    let desiredPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;
    let smoothing = 0.0015;
    let fov = BASE_FOV;

    switch (this.mode) {
      case 'cabina': {
        // A la altura de los ojos del piloto, ligeramente a la izquierda.
        desiredPos = new THREE.Vector3(pos.x, pos.y + 1.35, pos.z)
          .add(fwd.clone().multiplyScalar(-0.1))
          .add(right.clone().multiplyScalar(-0.12));
        desiredLook = new THREE.Vector3(pos.x, pos.y + 1.2, pos.z).add(
          fwd.clone().multiplyScalar(18),
        );
        smoothing = 0.00002; // casi rigida: es la cabeza del piloto
        fov = BASE_FOV + speedRatio * 12;
        break;
      }
      case 'cinematica': {
        // Orbita lenta alrededor del kart, para menus y repeticiones.
        this.orbitAngle += dt * 0.35;
        const radius = 12;
        desiredPos = new THREE.Vector3(
          pos.x + Math.cos(this.orbitAngle) * radius,
          pos.y + 4.5,
          pos.z + Math.sin(this.orbitAngle) * radius,
        );
        desiredLook = new THREE.Vector3(pos.x, pos.y + 1.2, pos.z);
        smoothing = 0.02;
        fov = 52;
        break;
      }
      case 'espectador': {
        desiredPos = new THREE.Vector3(pos.x, pos.y + 26, pos.z).add(
          fwd.clone().multiplyScalar(-16),
        );
        desiredLook = new THREE.Vector3(pos.x, pos.y, pos.z).add(fwd.clone().multiplyScalar(10));
        smoothing = 0.004;
        fov = 60;
        break;
      }
      default: {
        /*
          Persecucion: mas lejos y mas baja cuanto mas rapido vas.

          Encima, dos correcciones por pantalla que se suman en la
          distancia pero no en lo demas. La de estrechez sube tambien la
          camara, porque en vertical el kart tapa la pista y hay que
          mirarla un poco desde arriba. La de pantalla pequena solo aleja:
          ahi se ve la pista de sobra, lo que no se ve es de lejos.
        */
        const alejar = 1 + 0.42 * this.estrecha + 0.3 * this.pequena;
        const distance = (8.2 + speedRatio * 2.6) * alejar;
        /*
          La altura sube por los dos motivos, no solo por estrechez.

          En horizontal la camara se alejaba sin subir nada, y alejarse a
          la misma altura APLANA la vista: baja el angulo de picado y la
          pista se ve de canto en vez de desde arriba. Justo lo contrario
          de lo que se pedia, que era ver la pista.

          Por eso la correccion de pantalla pequena lleva el MISMO 0,3
          que lleva en la distancia: asi la camara se aleja por su propia
          linea de vision y lo unico que cambia es el tamano al que se ve
          todo. Es lo que se quiere, porque en horizontal el problema no
          es el encuadre —de ancho sobra— es que seis pulgadas son seis
          pulgadas. La de estrechez si cambia el angulo a proposito: en
          vertical el kart tapa la pista y hay que mirarla desde arriba.
        */
        const height =
          (3.5 + speedRatio * 0.5) * (1 + 0.3 * this.estrecha + 0.3 * this.pequena);
        // Al derrapar la camara se queda un poco "por detras" del giro, lo que
        // hace que el derrape se vea espectacular.
        const driftOffset = state.drifting ? -Math.sign(state.steerAngle) * 1.8 : 0;
        desiredPos = new THREE.Vector3(pos.x, pos.y + height, pos.z)
          .add(fwd.clone().multiplyScalar(-distance))
          .add(right.clone().multiplyScalar(driftOffset));
        desiredLook = new THREE.Vector3(pos.x, pos.y + 1.3, pos.z).add(
          fwd.clone().multiplyScalar(9 + speedRatio * 5),
        );
        smoothing = 0.0009;
        // El angulo solo se abre por estrechez. Ver `resize`: abrirlo en
        // una pantalla ancha es lo que deformaba la imagen.
        fov = BASE_FOV + speedRatio * 14 + (state.boostTime > 0 ? 6 : 0) + 9 * this.estrecha;
        break;
      }
    }

    if (!this.initialised) {
      this.position.copy(desiredPos);
      this.lookAt.copy(desiredLook);
      this.initialised = true;
    } else {
      this.position.x = damp(this.position.x, desiredPos.x, smoothing, dt);
      this.position.y = damp(this.position.y, desiredPos.y, smoothing, dt);
      this.position.z = damp(this.position.z, desiredPos.z, smoothing, dt);
      this.lookAt.x = damp(this.lookAt.x, desiredLook.x, smoothing * 0.5, dt);
      this.lookAt.y = damp(this.lookAt.y, desiredLook.y, smoothing * 0.5, dt);
      this.lookAt.z = damp(this.lookAt.z, desiredLook.z, smoothing * 0.5, dt);
    }

    // Sacudida: ruido que decae rapido.
    if (this.shake > 0.001) {
      this.shake = Math.max(0, this.shake - dt * 2.4);
      const s = this.shake * 0.35;
      this.camera.position.set(
        this.position.x + (Math.random() - 0.5) * s,
        this.position.y + (Math.random() - 0.5) * s,
        this.position.z + (Math.random() - 0.5) * s,
      );
    } else {
      this.camera.position.copy(this.position);
    }

    this.camera.lookAt(this.lookAt);

    // Inclinar el horizonte un poco al derrapar: truco clasico de kart.
    if (this.mode === 'persecucion' || this.mode === 'cabina') {
      const tilt = state.drifting ? -state.steerAngle * 0.1 : -state.steerAngle * 0.03;
      this.camera.rotateZ(tilt);
    }

    // El techo se aplica al final y a todos los modos: es una propiedad de
    // la pantalla, no del modo de camara, y ninguno tiene excusa para
    // deformar la imagen.
    const targetFov = Math.min(fov, techoVertical(this.camera.aspect));
    this.camera.fov = damp(this.camera.fov, targetFov, 0.02, dt);
    this.camera.updateProjectionMatrix();
  }
}
