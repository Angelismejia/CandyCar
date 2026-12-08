/**
 * Los sonidos de la carrera, sintetizados.
 *
 * El juego tenía música y un golpe contra los obstáculos, y nada más: el
 * motor, el derrape y los objetos iban mudos, que es justo lo que hace que
 * una carrera se sienta de cartón. Esto los cubre.
 *
 * Tres decisiones que explican el resto:
 *
 * 1. **Se sintetiza, no se cargan ficheros.** Un `.mp3` por sonido serían
 *    varios cientos de kilobytes a descargar, y el juego acaba de bajar de
 *    2.632 KB a 848. Con `AudioContext` esto pesa cero y además el motor
 *    puede seguir la velocidad de forma continua, cosa que con un audio
 *    grabado habría que fingir repitiéndolo en bucle.
 *
 * 2. **Hay dos clases de sonido y se tratan distinto.** Los *continuos*
 *    —motor y derrape— se crean una vez y viven mientras dura la carrera;
 *    solo se les mueve el volumen y el tono. Los *puntuales* —un objeto, un
 *    golpe— se crean, suenan y se tiran. Mezclarlos era lo que hacía que el
 *    código anterior solo supiera hacer lo segundo.
 *
 * 3. **Nada de esto puede tirar la carrera.** El audio del navegador falla
 *    de maneras tontas —el móvil lo bloquea hasta que tocas la pantalla, o
 *    el contexto se suspende al cambiar de pestaña— y ninguna de esas es
 *    razón para que el juego se caiga. Todo va envuelto y, si algo revienta,
 *    se juega en silencio.
 */

/** Un sonido puntual: el perfil mínimo para describirlo. */
interface Golpe {
  /** Onda. `noise` es ruido blanco, para roces y explosiones. */
  onda: OscillatorType | 'noise';
  /** Frecuencia inicial, en Hz. Se ignora con `noise`. */
  desde: number;
  /** Frecuencia final: hacia arriba suena a premio, hacia abajo a castigo. */
  hasta: number;
  /** Cuánto dura, en segundos. */
  dura: number;
  /** Volumen relativo, de 0 a 1. */
  fuerza: number;
}

/**
 * El catálogo.
 *
 * Están aquí y no repartidos por el motor para que se puedan comparar de un
 * vistazo: lo que importa de un sonido de juego no es cómo suena solo, sino
 * si se distingue de los otros con el coche a 150.
 */
const GOLPES = {
  /** Chocar con un obstáculo: grave y seco. */
  obstaculo: { onda: 'triangle', desde: 360, hasta: 125, dura: 0.16, fuerza: 0.16 },
  /** Recibir un impacto: lo mismo pero peor. */
  golpe: { onda: 'sawtooth', desde: 300, hasta: 80, dura: 0.3, fuerza: 0.22 },
  /** Coger una caja: sube, porque es bueno. */
  objetoCogido: { onda: 'square', desde: 520, hasta: 980, dura: 0.14, fuerza: 0.1 },
  /** Lanzar o usar un objeto. */
  objetoUsado: { onda: 'sawtooth', desde: 740, hasta: 360, dura: 0.2, fuerza: 0.14 },
  /** Moneda o menta. Corto y agudo: suena muchas veces por vuelta. */
  moneda: { onda: 'sine', desde: 1180, hasta: 1760, dura: 0.1, fuerza: 0.09 },
  /** El mini-turbo del derrape: el premio de la maniobra. */
  turbo: { onda: 'sawtooth', desde: 220, hasta: 880, dura: 0.34, fuerza: 0.2 },
  /** La habilidad del piloto: más larga y más llena que el turbo. */
  habilidad: { onda: 'square', desde: 300, hasta: 1200, dura: 0.5, fuerza: 0.22 },
  /** El escudo al romperse: cristal. */
  escudo: { onda: 'noise', desde: 0, hasta: 0, dura: 0.26, fuerza: 0.18 },
  /** Caer al suelo después de un salto. */
  aterrizaje: { onda: 'noise', desde: 0, hasta: 0, dura: 0.14, fuerza: 0.12 },
  /** Cada número de la cuenta atrás. */
  cuenta: { onda: 'sine', desde: 660, hasta: 660, dura: 0.16, fuerza: 0.2 },
  /** El «¡YA!» de la salida: la misma nota, una octava arriba y más larga. */
  salida: { onda: 'sine', desde: 1320, hasta: 1320, dura: 0.45, fuerza: 0.26 },
  /** Cruzar la meta. */
  meta: { onda: 'square', desde: 880, hasta: 1320, dura: 0.5, fuerza: 0.22 },
} as const satisfies Record<string, Golpe>;

export type SonidoPuntual = keyof typeof GOLPES;

/** Cómo va el kart del jugador, que es lo único que suena en continuo. */
export interface EstadoSonoro {
  /** Velocidad en unidades por segundo. */
  velocidad: number;
  /** Velocidad máxima del kart, para saber qué fracción es la de arriba. */
  velocidadMaxima: number;
  /** true mientras derrapa. */
  derrapando: boolean;
  /** true mientras va por fuera de la pista. */
  fuera: boolean;
}

/** Medio segundo de ruido blanco, reutilizado por todos los sonidos. */
function crearRuido(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
  const datos = buffer.getChannelData(0);
  for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
  return buffer;
}

export class SonidoCarrera {
  private ctx: AudioContext | null = null;
  private maestro: GainNode | null = null;
  private ruido: AudioBuffer | null = null;

  /** El motor: dos osciladores en quinta para que no suene a pitido. */
  private motor: { grave: OscillatorNode; agudo: OscillatorNode; gain: GainNode } | null = null;
  /** El derrape: ruido pasado por un filtro de paso banda. */
  private derrape: { fuente: AudioBufferSourceNode; gain: GainNode } | null = null;

  private readonly volumen: number;
  /** Si el navegador no deja crear audio, se deja de intentar. */
  private roto = false;

  constructor(volumen = 0.8) {
    this.volumen = Math.max(0, Math.min(1, volumen));
  }

  /**
   * Devuelve el contexto, creándolo la primera vez.
   *
   * Se crea tarde a propósito: los navegadores bloquean el audio hasta que
   * el jugador toca algo, y un contexto creado al abrir la página nace
   * suspendido y ya no se recupera solo en algunos móviles.
   */
  private contexto(): AudioContext | null {
    if (this.roto) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    try {
      if (!window.AudioContext) {
        this.roto = true;
        return null;
      }
      const ctx = new window.AudioContext();
      const maestro = ctx.createGain();
      maestro.gain.value = this.volumen;
      maestro.connect(ctx.destination);
      this.ctx = ctx;
      this.maestro = maestro;
      this.ruido = crearRuido(ctx);
      return ctx;
    } catch {
      this.roto = true;
      return null;
    }
  }

  /** Dispara un sonido puntual. */
  reproducir(cual: SonidoPuntual): void {
    const ctx = this.contexto();
    if (!ctx || !this.maestro) return;
    const g: Golpe = GOLPES[cual];
    try {
      const ahora = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ahora);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, g.fuerza), ahora + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, ahora + g.dura);
      gain.connect(this.maestro);

      let fuente: AudioScheduledSourceNode;
      if (g.onda === 'noise') {
        const n = ctx.createBufferSource();
        n.buffer = this.ruido;
        // El filtro es lo que separa un cristal de una explosión: sin él,
        // todo el ruido blanco suena igual.
        const filtro = ctx.createBiquadFilter();
        filtro.type = 'bandpass';
        filtro.frequency.value = cual === 'escudo' ? 2600 : 420;
        filtro.Q.value = 1.1;
        n.connect(filtro).connect(gain);
        fuente = n;
      } else {
        const o = ctx.createOscillator();
        o.type = g.onda;
        o.frequency.setValueAtTime(g.desde, ahora);
        if (g.hasta !== g.desde) {
          o.frequency.exponentialRampToValueAtTime(Math.max(1, g.hasta), ahora + g.dura);
        }
        o.connect(gain);
        fuente = o;
      }

      fuente.start(ahora);
      fuente.stop(ahora + g.dura + 0.02);
      fuente.onended = () => {
        try {
          fuente.disconnect();
          gain.disconnect();
        } catch {
          /* ya estaba desconectado */
        }
      };
    } catch {
      /* un sonido que no sale no es motivo para parar la carrera */
    }
  }

  /** Arranca los sonidos continuos. Idempotente. */
  arrancarMotor(): void {
    const ctx = this.contexto();
    if (!ctx || !this.maestro || this.motor) return;
    try {
      const ahora = ctx.currentTime;

      // --- Motor ---------------------------------------------------------
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.maestro);
      const grave = ctx.createOscillator();
      grave.type = 'sawtooth';
      grave.frequency.value = 60;
      // El segundo oscilador va una quinta por encima. Un kart con un solo
      // tono suena a zumbido de mosca; con dos, a motor.
      const agudo = ctx.createOscillator();
      agudo.type = 'square';
      agudo.frequency.value = 90;
      const suave = ctx.createGain();
      suave.gain.value = 0.35;
      grave.connect(gain);
      agudo.connect(suave).connect(gain);
      grave.start(ahora);
      agudo.start(ahora);
      this.motor = { grave, agudo, gain };

      // --- Derrape -------------------------------------------------------
      const dGain = ctx.createGain();
      dGain.gain.value = 0;
      dGain.connect(this.maestro);
      const dFiltro = ctx.createBiquadFilter();
      dFiltro.type = 'bandpass';
      dFiltro.frequency.value = 1500;
      dFiltro.Q.value = 0.8;
      const fuente = ctx.createBufferSource();
      fuente.buffer = this.ruido;
      fuente.loop = true;
      fuente.connect(dFiltro).connect(dGain);
      fuente.start(ahora);
      this.derrape = { fuente, gain: dGain };
    } catch {
      this.motor = null;
      this.derrape = null;
    }
  }

  /**
   * Pone el motor y el derrape al día. Se llama en cada fotograma.
   *
   * Todo va con `setTargetAtTime` y no asignando el valor directo: a 60
   * fotogramas por segundo, saltar de un volumen a otro se oye como un
   * chasquido en cada cambio.
   */
  actualizar(e: EstadoSonoro): void {
    const ctx = this.ctx;
    if (!ctx || !this.motor || !this.derrape) return;
    try {
      const ahora = ctx.currentTime;
      const ratio = Math.max(0, Math.min(1, e.velocidad / Math.max(1, e.velocidadMaxima)));

      // Las revoluciones no suben lineales: de parado a medio gas se nota
      // mucho mas que de medio a tope, igual que en un motor de verdad.
      const tono = 48 + Math.pow(ratio, 0.75) * 150;
      this.motor.grave.frequency.setTargetAtTime(tono, ahora, 0.06);
      this.motor.agudo.frequency.setTargetAtTime(tono * 1.5, ahora, 0.06);
      // Al ralenti se oye, pero poco: un kart parado no esta en silencio.
      const vol = (0.016 + ratio * 0.05) * (e.fuera ? 1.35 : 1);
      this.motor.gain.gain.setTargetAtTime(vol, ahora, 0.08);

      // El derrape entra y sale rapido: es una maniobra corta y el sonido
      // es la mitad de la recompensa.
      const dVol = e.derrapando ? 0.075 * (0.4 + ratio * 0.6) : 0;
      this.derrape.gain.gain.setTargetAtTime(dVol, ahora, e.derrapando ? 0.03 : 0.12);
    } catch {
      /* ver arriba */
    }
  }

  /** Para los continuos y suelta el contexto. */
  destruir(): void {
    try {
      this.motor?.grave.stop();
      this.motor?.agudo.stop();
      this.derrape?.fuente.stop();
    } catch {
      /* ya parados */
    }
    this.motor = null;
    this.derrape = null;
    try {
      void this.ctx?.close();
    } catch {
      /* ya cerrado */
    }
    this.ctx = null;
    this.maestro = null;
  }
}
