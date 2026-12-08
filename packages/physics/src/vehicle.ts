/**
 * Simulacion arcade del kart.
 *
 * Modelo: separamos la velocidad del kart en su componente HACIA ADELANTE y su
 * componente LATERAL respecto a hacia donde mira el morro.
 *
 *   - El acelerador y el freno actuan solo sobre la componente de adelante.
 *   - Girar rota el morro del kart (y con el, su marco de referencia).
 *   - La componente lateral se va muriendo a un ritmo que llamamos "agarre".
 *
 * Ese ultimo punto es todo el secreto del derrape: con agarre alto la velocidad
 * lateral desaparece al instante y el kart va justo donde apunta; con agarre
 * bajo (derrapando, o sobre hielo) la velocidad lateral sobrevive y el kart
 * sigue desplazandose de lado mientras el morro ya ha girado.
 *
 * No usamos un motor de fisica de cuerpos rigidos a proposito: este codigo debe
 * correr identico en el navegador y en Node para que el servidor pueda ser
 * autoritativo y el cliente pueda predecir. Ver IMPLEMENTATION_STATUS.md.
 */

import {
  clamp,
  type InputState,
  type TrackDefinition,
  type TrackGeometry,
  type TrackProjection,
  type VehicleState,
} from '@candy-car/shared';
import type { VehicleTuning } from './tuning.js';

/** Estado de simulacion de un kart: lo que se sincroniza mas datos de trabajo locales. */
export interface VehicleSim {
  state: VehicleState;
  /** Ultima muestra de pista cercana: acelera la proyeccion del frame siguiente. */
  hintIndex: number;
  projection: TrackProjection;
  /** Altura del asfalto en el frame anterior, para detectar rampas. */
  prevSurfaceY: number;
  /** Se pone a true un frame cuando el kart acaba de aterrizar (efectos de polvo). */
  justLanded: boolean;
  /** Se pone a true un frame cuando se libera un mini-turbo. */
  justBoosted: boolean;
}

export function createVehicleState(x: number, y: number, z: number, yaw: number): VehicleState {
  return {
    position: { x, y, z },
    yaw,
    roll: 0,
    pitch: 0,
    velocity: { x: 0, y: 0, z: 0 },
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
    airborne: false,
    offRoad: false,
    drifting: false,
    driftCharge: 0,
    boostTime: 0,
    nitro: 0,
    spinOutTime: 0,
    shieldTime: 0,
    lowGripTime: 0,
    habilidadTime: 0,
    habilidadRecarga: 0,
    screenSplatterTime: 0,
    gliding: false,
  };
}

export function createVehicleSim(
  track: TrackGeometry,
  x: number,
  y: number,
  z: number,
  yaw: number,
): VehicleSim {
  const state = createVehicleState(x, y, z, yaw);
  const projection = track.project(x, z);
  return {
    state,
    hintIndex: projection.sampleIndex,
    projection,
    prevSurfaceY: projection.surfaceY,
    justLanded: false,
    justBoosted: false,
  };
}

/**
 * Cuanto gira el kart a una velocidad dada, de 0 a 1.
 * Parado no gira, a velocidad media gira al maximo y en punta se vuelve estable
 * (si no, a 190 km/h el kart daria trompos con un toque de volante).
 */
function turnResponse(speed: number, maxSpeed: number): number {
  const v = Math.abs(speed);
  if (v < 0.2) return 0;
  // Sube rapido: a 5 m/s (18 km/h) ya giras al maximo. Con una rampa mas lenta
  // el kart se siente "muerto" justo cuando mas falta hace girar, que es al
  // salir de un choque o de una trompa.
  const rampUp = clamp(v / 5, 0, 1);
  const ratio = clamp(v / maxSpeed, 0, 1);
  const highSpeedFalloff = 1 - ratio * 0.45;
  return rampUp * highSpeedFalloff;
}

export interface StepContext {
  track: TrackGeometry;
  def: TrackDefinition;
  tuning: VehicleTuning;
  dt: number;
}

/**
 * Avanza un kart un paso fijo de fisica.
 * Muta `sim` en sitio: en un bucle de juego a 60 Hz crear objetos nuevos cada
 * paso es basura para el recolector.
 */
export function stepVehicle(sim: VehicleSim, input: InputState, ctx: StepContext): void {
  const { track, def, tuning, dt } = ctx;
  const st = sim.state;
  sim.justLanded = false;
  sim.justBoosted = false;

  // --- Marco de referencia del kart -------------------------------------
  // yaw = 0 mira hacia +Z, igual que el rumbo que devuelve la pista.
  const fwdX = Math.sin(st.yaw);
  const fwdZ = Math.cos(st.yaw);
  const rightX = Math.cos(st.yaw);
  const rightZ = -Math.sin(st.yaw);

  let vForward = st.velocity.x * fwdX + st.velocity.z * fwdZ;
  let vLateral = st.velocity.x * rightX + st.velocity.z * rightZ;

  // --- Descontrol tras un golpe ----------------------------------------
  if (st.spinOutTime > 0) {
    st.spinOutTime = Math.max(0, st.spinOutTime - dt);
    st.yaw += 9 * dt;
    vForward *= 1 - 2.4 * dt;
    st.drifting = false;
    st.driftCharge = 0;
  }

  const controllable = st.spinOutTime <= 0;
  if (st.shieldTime > 0) st.shieldTime = Math.max(0, st.shieldTime - dt);
  if (st.lowGripTime > 0) st.lowGripTime = Math.max(0, st.lowGripTime - dt);
  if (st.habilidadTime > 0) st.habilidadTime = Math.max(0, st.habilidadTime - dt);
  if (st.habilidadRecarga > 0) st.habilidadRecarga = Math.max(0, st.habilidadRecarga - dt);
  if (st.screenSplatterTime > 0) {
    st.screenSplatterTime = Math.max(0, st.screenSplatterTime - dt);
  }

  // Una mancha de chocolate o una ráfaga de hielo reducen el agarre a la
  // mitad: el kart sigue respondiendo, pero se va de atrás en cada curva.
  const surfaceGrip = def.surfaceGrip * (st.lowGripTime > 0 ? 0.5 : 1);

  // --- Limite de velocidad segun superficie e impulso -------------------
  const offRoadFactor = st.offRoad ? def.offRoadSpeedFactor : 1;
  const boosting = st.boostTime > 0;
  const speedCap = (tuning.maxSpeed + (boosting ? tuning.boostSpeedBonus : 0)) * offRoadFactor;

  // --- Acelerador, freno y marcha atras ---------------------------------
  const throttle = controllable ? clamp(input.throttle, 0, 1) : 0;
  const brake = controllable ? clamp(input.brake, 0, 1) : 0;

  if (st.airborne) {
    // En el aire no hay tracción, solo resistencia. Con el planeador
    // desplegado el kart apenas pierde velocidad: de eso va planear.
    vForward -= Math.sign(vForward) * (st.gliding ? 0.12 : 0.6) * dt;
  } else if (throttle > 0.01 && vForward >= -0.2) {
    const accel = boosting ? tuning.boostAcceleration : tuning.acceleration;
    // Cerca del limite la aceleracion se desvanece, no se corta de golpe.
    const headroom = clamp(1 - vForward / Math.max(speedCap, 1), 0, 1);
    vForward += accel * throttle * (0.25 + 0.75 * headroom) * dt;
  } else if (brake > 0.01) {
    if (vForward > 0.2) {
      vForward -= tuning.braking * brake * dt;
    } else {
      // Ya casi parado: el freno se convierte en marcha atras.
      vForward -= tuning.acceleration * 0.55 * brake * dt;
      vForward = Math.max(vForward, -tuning.maxReverseSpeed);
    }
  } else {
    // Soltar el gas frena por rozamiento.
    const drag = tuning.coastDrag * (st.offRoad ? 2.6 : 1);
    if (vForward > 0) vForward = Math.max(0, vForward - drag * dt);
    else if (vForward < 0) vForward = Math.min(0, vForward + drag * dt);
  }

  // Fuera de pista tambien se pierde velocidad ya ganada.
  if (st.offRoad && vForward > speedCap) {
    vForward -= (vForward - speedCap) * 3.2 * dt;
  }
  vForward = clamp(vForward, -tuning.maxReverseSpeed, speedCap + 2);

  // --- Direccion ---------------------------------------------------------
  const steerInput = controllable ? clamp(input.steer, -1, 1) : 0;
  const targetWheel = steerInput * tuning.maxWheelAngle;
  st.steerAngle += (targetWheel - st.steerAngle) * clamp(tuning.wheelResponse * dt, 0, 1);

  // --- Derrape -----------------------------------------------------------
  const wantsDrift =
    controllable && input.drift && !st.airborne && vForward > 9 && Math.abs(steerInput) > 0.15;

  if (wantsDrift) {
    if (!st.drifting) st.drifting = true;
    st.driftCharge = clamp(st.driftCharge + dt / tuning.driftChargeTime, 0, 1);
  } else if (st.drifting) {
    // Al soltar: si cargaste suficiente, sale mini-turbo.
    if (st.driftCharge > 0.33) {
      st.boostTime = Math.max(st.boostTime, 0.45 + st.driftCharge * 1.15);
      sim.justBoosted = true;
    }
    st.drifting = false;
    st.driftCharge = 0;
  }

  // --- Rotacion del kart -------------------------------------------------
  if (st.gliding && controllable) {
    // Planeando se gira, pero con mucha menos autoridad que en el suelo:
    // tienes que elegir la trayectoria antes de despegar.
    const wheelNorm = st.steerAngle / tuning.maxWheelAngle;
    st.yaw -= wheelNorm * tuning.maxTurnRate * 0.42 * dt;
    const targetRoll = -wheelNorm * 0.3;
    st.roll += (targetRoll - st.roll) * clamp(5 * dt, 0, 1);
  } else if (!st.airborne && controllable) {
    const response = turnResponse(vForward, tuning.maxSpeed);
    const driftBonus = st.drifting ? tuning.driftTurnBonus : 1;
    const wheelNorm = st.steerAngle / tuning.maxWheelAngle;
    const direction = vForward < -0.2 ? -1 : 1; // marcha atras invierte el giro
    const yawRate =
      wheelNorm * tuning.maxTurnRate * response * driftBonus * direction * surfaceGrip;
    // RESTA, no suma.
    //
    // Three.js usa un sistema de coordenadas a derechas con Y hacia arriba, y
    // nuestro "adelante" es (sin yaw, 0, cos yaw). En ese sistema, aumentar el
    // angulo de giro sobre Y rota en sentido antihorario visto desde arriba,
    // es decir, HACIA LA IZQUIERDA. Como `steer` = +1 significa "derecha",
    // hay que restar. Sumar hacia que pulsar derecha girara a la izquierda.
    st.yaw -= yawRate * dt;

    // Inclinacion visual: el kart se tumba hacia fuera de la curva.
    const targetRoll = -wheelNorm * response * (st.drifting ? 0.22 : 0.1);
    st.roll += (targetRoll - st.roll) * clamp(8 * dt, 0, 1);
  } else {
    st.roll += (0 - st.roll) * clamp(4 * dt, 0, 1);
  }

  // --- Agarre lateral: aqui se decide si derrapas o no -------------------
  const baseGrip = st.drifting ? tuning.driftGripRate : tuning.gripRate;
  const gripRate = baseGrip * surfaceGrip * (st.offRoad ? 0.55 : 1) * (st.airborne ? 0.15 : 1);
  vLateral *= Math.exp(-gripRate * dt);

  // Al derrapar, parte del empuje se transfiere al lateral: esa es la patinada.
  // El kart desliza hacia FUERA de la curva: girando a la derecha se va hacia
  // su izquierda, que es justo el sentido positivo de `vLateral`.
  if (st.drifting) {
    vLateral += (st.steerAngle / tuning.maxWheelAngle) * vForward * 0.55 * dt;
  }

  // --- Recomponer la velocidad en el marco NUEVO -------------------------
  const nFwdX = Math.sin(st.yaw);
  const nFwdZ = Math.cos(st.yaw);
  const nRightX = Math.cos(st.yaw);
  const nRightZ = -Math.sin(st.yaw);

  st.velocity.x = nFwdX * vForward + nRightX * vLateral;
  st.velocity.z = nFwdZ * vForward + nRightZ * vLateral;
  st.speed = vForward;

  // --- Integrar posicion horizontal --------------------------------------
  st.position.x += st.velocity.x * dt;
  st.position.z += st.velocity.z * dt;

  // --- Donde estamos respecto a la pista ---------------------------------
  const proj = track.project(st.position.x, st.position.z, sim.hintIndex);
  sim.projection = proj;
  sim.hintIndex = proj.sampleIndex;
  st.offRoad = proj.offRoad;

  // --- Muro blando: no te deja irte infinitamente lejos ------------------
  //
  // La clave para que choque bien es DESLIZAR, no rebotar. Quitamos solo la
  // componente de velocidad perpendicular al muro y dejamos intacta la que va
  // paralela: el kart raspa la barrera y sigue avanzando. Un rebote elastico
  // (o matar toda la velocidad) hace que un roce a 150 km/h te deje parado, y
  // eso se siente como si el juego no respondiera.
  const wallLimit = track.halfWidth + 9;
  if (Math.abs(proj.lateral) > wallLimit) {
    const over = Math.abs(proj.lateral) - wallLimit;
    const side = Math.sign(proj.lateral);
    const sample = track.sampleAtDistance(proj.distance);
    // Empujar de vuelta justo lo necesario para salir del muro.
    st.position.x -= sample.right.x * side * over;
    st.position.z -= sample.right.z * side * over;

    const nx = sample.right.x * side;
    const nz = sample.right.z * side;
    const intoWall = st.velocity.x * nx + st.velocity.z * nz;
    if (intoWall > 0) {
      st.velocity.x -= nx * intoWall;
      st.velocity.z -= nz * intoWall;
      // Penalizacion proporcional: rozar apenas cuesta nada, empotrarse de
      // frente cuesta caro. Nunca baja del 60% de la velocidad que llevabas.
      const frontal = clamp(intoWall / 18, 0, 1);
      st.speed *= 1 - frontal * 0.4;
      // Reorientar el morro hacia donde apunta la pista ayuda a salir del muro
      // en vez de quedarse raspando en paralelo eternamente.
      const alongWall = st.velocity.x * sample.tangent.x + st.velocity.z * sample.tangent.z;
      if (Math.abs(alongWall) > 3) {
        const target = alongWall > 0 ? sample.yaw : sample.yaw + Math.PI;
        let diff = target - st.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        st.yaw += diff * clamp(2.5 * dt, 0, 0.35);
      }
    }
  }

  // --- Vertical: gravedad, rampas y aterrizajes --------------------------
  const surfaceY = proj.surfaceY;
  const climbRate = (surfaceY - sim.prevSurfaceY) / dt;
  sim.prevSurfaceY = surfaceY;

  if (st.airborne) {
    // El planeador no anula la gravedad: la frena. Se sigue bajando, pero
    // despacio, y eso convierte una caída en un tramo de vuelo.
    const gravedad = st.gliding ? tuning.gravity * 0.22 : tuning.gravity;
    st.velocity.y -= gravedad * dt;
    // Y limita la velocidad de caída, como una tela que frena el descenso.
    if (st.gliding && st.velocity.y < -7) st.velocity.y = -7;
    st.position.y += st.velocity.y * dt;
    if (st.position.y <= surfaceY) {
      st.position.y = surfaceY;
      st.velocity.y = 0;
      st.airborne = false;
      // Planear y aterrizar bien da un empujoncito: premia volar lejos.
      if (st.gliding) {
        st.gliding = false;
        st.boostTime = Math.max(st.boostTime, 0.3);
      }
      sim.justLanded = true;
      st.speed *= 0.97;
    }
  } else {
    // Una bajada brusca a buena velocidad despega el kart: eso son las rampas.
    if (climbRate < -7 && vForward > 14) {
      st.airborne = true;
      st.velocity.y = Math.max(climbRate * 0.35, -6);
    } else {
      st.position.y = surfaceY;
      st.velocity.y = 0;
    }
  }

  // Morro arriba al subir, abajo al bajar o en el aire.
  const targetPitch = st.airborne ? clamp(st.velocity.y * 0.03, -0.25, 0.25) : clamp(-climbRate * 0.012, -0.2, 0.2);
  st.pitch += (targetPitch - st.pitch) * clamp(6 * dt, 0, 1);

  // --- Impulso y nitro ---------------------------------------------------
  if (st.boostTime > 0) st.boostTime = Math.max(0, st.boostTime - dt);

  if (controllable && input.nitro && st.nitro > 0.02) {
    st.nitro = Math.max(0, st.nitro - dt * 0.42);
    st.boostTime = Math.max(st.boostTime, 0.14);
  } else {
    // El nitro se rellena rodando: mas rapido si vas rapido.
    st.nitro = clamp(st.nitro + dt * (0.035 + Math.abs(vForward) / tuning.maxSpeed * 0.055), 0, 1);
  }

  // --- Animacion de ruedas ------------------------------------------------
  // Radio de rueda 0.42 m: radianes = distancia / radio.
  st.wheelSpin = (st.wheelSpin + (vForward / 0.42) * dt) % (Math.PI * 2);

  // Por si algun calculo se va a NaN, dejamos el kart en un estado valido.
  if (!Number.isFinite(st.position.x) || !Number.isFinite(st.position.z)) {
    respawnVehicle(sim, track);
  }
}

/** Devuelve el kart al centro de la pista mirando hacia adelante. */
export function respawnVehicle(sim: VehicleSim, track: TrackGeometry, atDistance?: number): void {
  const st = sim.state;
  const distance = atDistance ?? sim.projection.distance;
  const sample = track.sampleAtDistance(distance);
  st.position.x = sample.position.x;
  st.position.y = sample.position.y + 0.4;
  st.position.z = sample.position.z;
  st.yaw = sample.yaw;
  st.roll = 0;
  st.pitch = 0;
  st.velocity.x = 0;
  st.velocity.y = 0;
  st.velocity.z = 0;
  st.speed = 0;
  st.steerAngle = 0;
  st.drifting = false;
  st.driftCharge = 0;
  st.boostTime = 0;
  st.spinOutTime = 0;
  st.lowGripTime = 0;
  st.habilidadTime = 0;
  st.gliding = false;
  st.airborne = false;
  st.offRoad = false;
  const proj = track.project(st.position.x, st.position.z);
  sim.projection = proj;
  sim.hintIndex = proj.sampleIndex;
  sim.prevSurfaceY = proj.surfaceY;
}

/**
 * Lanza el kart al aire con el planeador desplegado.
 *
 * Es el gesto de las rampas: subes, despliegas y cruzas volando el trozo que
 * por abajo tendrías que rodear. Mientras planeas sigues girando, pero poco:
 * la trayectoria se decide antes de despegar.
 */
export function lanzarPlaneador(sim: VehicleSim, empuje = 13): void {
  const st = sim.state;
  if (st.gliding) return;
  st.airborne = true;
  st.gliding = true;
  st.velocity.y = Math.max(st.velocity.y, empuje);
  st.drifting = false;
  st.driftCharge = 0;
}

/** Aplica un impulso (plataforma de turbo, objeto, habilidad especial). */
export function applyBoost(sim: VehicleSim, seconds: number): void {
  sim.state.boostTime = Math.max(sim.state.boostTime, seconds);
}

/** Deja al kart sin control unos instantes (rayo, choque fuerte). */
/**
 * Deja al kart sin control unos instantes (trampa, rayo, choque fuerte).
 * Devuelve false si el escudo absorbió el golpe, que es justo para lo que
 * sirve el escudo: se gasta y te deja seguir.
 */
export function applySpinOut(
  sim: VehicleSim,
  seconds: number,
  tuning: VehicleTuning,
): boolean {
  if (sim.state.shieldTime > 0) {
    sim.state.shieldTime = 0;
    return false;
  }
  sim.state.spinOutTime = Math.max(sim.state.spinOutTime, seconds * tuning.spinOutFactor);
  sim.state.boostTime = 0;
  sim.state.drifting = false;
  sim.state.driftCharge = 0;
  return true;
}

/** Reduce el agarre durante unos segundos (mancha, hielo). */
export function applyLowGrip(sim: VehicleSim, seconds: number): void {
  /*
    La habilidad especial protege del resbalon.

    Cada piloto describe la suya como un momento de dominio —«agarre
    perfecto», «derrape mejorado», «llamarada»—, asi que pisar una mancha
    justo entonces y salir dando bandazos la convertiria en un castigo. Dura
    poco y tiene recarga larga: no desequilibra nada.
  */
  if (sim.state.habilidadTime > 0) return;
  sim.state.lowGripTime = Math.max(sim.state.lowGripTime, seconds);
}

/** Activa el escudo. */
export function applyShield(sim: VehicleSim, seconds: number): void {
  sim.state.shieldTime = Math.max(sim.state.shieldTime, seconds);
}

/**
 * Colisiones entre karts: empujon mutuo proporcional a la masa.
 * Es a proposito mas "goma" que realista; en un kart arcade los toques
 * tienen que ser divertidos, no un accidente de trafico.
 */
export function resolveKartCollisions(
  sims: { sim: VehicleSim; mass: number }[],
  radius = 1.5,
): void {
  const minDist = radius * 2;
  for (let i = 0; i < sims.length; i++) {
    for (let j = i + 1; j < sims.length; j++) {
      const a = sims[i]!;
      const b = sims[j]!;
      const ax = a.sim.state.position;
      const bx = b.sim.state.position;
      const dx = bx.x - ax.x;
      const dz = bx.z - ax.z;
      const dy = bx.y - ax.y;
      if (Math.abs(dy) > 3) continue; // uno va por encima del otro, no choca
      const distSq = dx * dx + dz * dz;
      if (distSq > minDist * minDist || distSq < 1e-6) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;
      const totalMass = a.mass + b.mass;
      const aShare = b.mass / totalMass;
      const bShare = a.mass / totalMass;

      ax.x -= nx * overlap * aShare;
      ax.z -= nz * overlap * aShare;
      bx.x += nx * overlap * bShare;
      bx.z += nz * overlap * bShare;

      // Intercambio de impulso a lo largo de la normal.
      const av = a.sim.state.velocity;
      const bv = b.sim.state.velocity;
      const relative = (bv.x - av.x) * nx + (bv.z - av.z) * nz;
      if (relative < 0) {
        const impulse = -relative * 0.65;
        av.x -= nx * impulse * aShare;
        av.z -= nz * impulse * aShare;
        bv.x += nx * impulse * bShare;
        bv.z += nz * impulse * bShare;
      }
    }
  }
}
