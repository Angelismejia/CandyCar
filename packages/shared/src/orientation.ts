/**
 * De los sensores del telefono a un angulo de volante.
 *
 * El navegador nos da tres angulos de Euler (alpha, beta, gamma). Trabajar
 * directamente con ellos es una trampa: tienen discontinuidades (el famoso
 * bloqueo de cardan) justo en posiciones que un jugador alcanza sin querer,
 * y el resultado es que el volante pega saltos de 180 grados.
 *
 * Por eso aqui hacemos tres pasos:
 *
 *   1. Convertimos los tres angulos a un cuaternion, que no tiene esas
 *      discontinuidades.
 *   2. Con el cuaternion calculamos hacia donde cae la GRAVEDAD vista desde el
 *      telefono.
 *   3. El angulo de ese vector alrededor de la pantalla es exactamente
 *      "cuanto has girado el movil como si fuera un volante", sin importar si
 *      lo tienes mas o menos inclinado hacia ti.
 *
 * Ese tercer punto es la clave: el jugador puede sujetar el telefono mas alto
 * o mas bajo y el volante no se mueve; solo responde a girarlo.
 *
 * Todo esto es matematica pura, sin DOM, para poder probarlo con tests.
 */

export interface Quaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}

const DEG = Math.PI / 180;

/**
 * Convierte los angulos de `deviceorientation` a cuaternion.
 *
 * El orden de rotacion que define la especificacion W3C es Z-X'-Y'' (alpha
 * sobre Z, luego beta sobre el nuevo X, luego gamma sobre el nuevo Y).
 */
export function quaternionFromDeviceOrientation(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
): Quaternion {
  const z = alphaDeg * DEG * 0.5;
  const x = betaDeg * DEG * 0.5;
  const y = gammaDeg * DEG * 0.5;

  const cZ = Math.cos(z);
  const sZ = Math.sin(z);
  const cX = Math.cos(x);
  const sX = Math.sin(x);
  const cY = Math.cos(y);
  const sY = Math.sin(y);

  return {
    x: sX * cY * cZ - cX * sY * sZ,
    y: cX * sY * cZ + sX * cY * sZ,
    z: cX * cY * sZ + sX * sY * cZ,
    w: cX * cY * cZ - sX * sY * sZ,
  };
}

/** Rota un vector por el conjugado de q: pasa del mundo al marco del telefono. */
function rotateByInverse(q: Quaternion, vx: number, vy: number, vz: number): [number, number, number] {
  // Conjugado = inverso para un cuaternion unitario.
  const { w } = q;
  const x = -q.x;
  const y = -q.y;
  const z = -q.z;

  // v' = q * v * q^-1, desarrollado.
  const ix = w * vx + y * vz - z * vy;
  const iy = w * vy + z * vx - x * vz;
  const iz = w * vz + x * vy - y * vx;
  const iw = -x * vx - y * vy - z * vz;

  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}

/**
 * Angulo de giro del telefono alrededor del eje que sale de su pantalla,
 * en grados, en el rango (-180, 180].
 *
 * `screenAngleDeg` es `screen.orientation.angle`: compensa que el contenido
 * de la pantalla tambien rota cuando el movil se pone en horizontal, para que
 * "girar a la derecha" signifique lo mismo en apaisado izquierdo y derecho.
 */
export function rollFromOrientation(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenAngleDeg = 0,
): number {
  const q = quaternionFromDeviceOrientation(alphaDeg, betaDeg, gammaDeg);
  // En la convencion W3C el eje Z del mundo apunta hacia arriba (contra la
  // gravedad). Visto desde el telefono, ese vector nos dice como lo sujetas.
  const [ux, uy] = rotateByInverse(q, 0, 0, 1);

  // Angulo de ese vector en el plano de la pantalla.
  const raw = Math.atan2(ux, uy) / DEG;
  return normalizeDeg(raw - screenAngleDeg);
}

/** Lleva un angulo en grados al rango (-180, 180]. */
export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/**
 * Estado del volante por sensores, con su calibracion y su suavizado.
 *
 * Se guarda aparte del React del mando para poder probarlo entero sin montar
 * un componente ni un navegador.
 */
export class SteeringTracker {
  /** Angulo que el jugador declaro como "centro". */
  private neutral = 0;
  /** Ultimo angulo crudo leido, en grados. */
  private lastRaw = 0;
  /** Valor suavizado que se envia. */
  private smoothed = 0;
  private hasReading = false;

  /** Procesa una lectura del sensor y devuelve el angulo relativo al centro. */
  read(alpha: number, beta: number, gamma: number, screenAngle = 0): number {
    this.lastRaw = rollFromOrientation(alpha, beta, gamma, screenAngle);
    this.hasReading = true;
    return normalizeDeg(this.lastRaw - this.neutral);
  }

  /** Toma la posicion actual como centro del volante. */
  calibrate(): void {
    this.neutral = this.lastRaw;
    this.smoothed = 0;
  }

  get calibrated(): boolean {
    return this.hasReading;
  }

  get neutralAngle(): number {
    return this.neutral;
  }

  /**
   * Suavizado exponencial del valor de volante.
   *
   * Los sensores de un movil son ruidosos: sin suavizar, el kart tiembla
   * parado. Demasiado suavizado y el volante responde tarde, que es peor.
   * Por eso es ajustable desde el propio mando.
   */
  smooth(value: number, smoothing: number, dt: number): number {
    const factor = smoothing <= 0 ? 1 : 1 - Math.pow(smoothing, dt * 60);
    this.smoothed += (value - this.smoothed) * Math.min(Math.max(factor, 0), 1);
    if (Math.abs(this.smoothed) < 0.001) this.smoothed = 0;
    return this.smoothed;
  }

  reset(): void {
    this.smoothed = 0;
  }
}
