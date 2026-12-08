/**
 * Entradas locales: teclado y mando de consola.
 *
 * Esta clase NO sabe nada del juego: solo traduce teclas y ejes a un
 * `InputState`, el mismo que produce el telefono o un bot. Por eso se puede
 * cambiar de mando a mitad de carrera sin que la fisica se entere.
 */

import { NEUTRAL_INPUT, clamp, type InputState } from '@candy-car/shared';

export type GameAction = 'camara' | 'pausa' | 'reiniciar';

/** Lo que pueden pulsar los botones en pantalla del movil. */
export interface TouchInput {
  acelerar: boolean;
  frenar: boolean;
  izquierda: boolean;
  derecha: boolean;
  derrape: boolean;
  objeto: boolean;
  nitro: boolean;
  rescate: boolean;
  /** Habilidad especial del piloto. */
  habilidad: boolean;
  /** Volante continuo: -1 todo a la izquierda, 1 todo a la derecha, 0 recto. */
  volante: number;
}

export const TOUCH_NEUTRO: TouchInput = {
  acelerar: false,
  frenar: false,
  izquierda: false,
  derecha: false,
  derrape: false,
  objeto: false,
  nitro: false,
  rescate: false,
  habilidad: false,
  volante: 0,
};

export interface KeyBindings {
  acelerar: string[];
  frenar: string[];
  izquierda: string[];
  derecha: string[];
  derrape: string[];
  objeto: string[];
  nitro: string[];
  rescate: string[];
  habilidad: string[];
  camara: string[];
  pausa: string[];
}

export const DEFAULT_BINDINGS: KeyBindings = {
  acelerar: ['KeyW', 'ArrowUp'],
  frenar: ['KeyS', 'ArrowDown'],
  izquierda: ['KeyA', 'ArrowLeft'],
  derecha: ['KeyD', 'ArrowRight'],
  derrape: ['Space'],
  objeto: ['KeyE'],
  nitro: ['ShiftLeft', 'ShiftRight'],
  rescate: ['KeyR'],
  // Q: a la izquierda del todo, lejos del resto y alcanzable con el menique
  // sin soltar WASD.
  habilidad: ['KeyQ'],
  camara: ['KeyC'],
  pausa: ['Escape'],
};

export class InputManager {
  private pressed = new Set<string>();
  private bindings: KeyBindings;
  private pendingActions: GameAction[] = [];
  private state: InputState = { ...NEUTRAL_INPUT };
  /** Direccion suavizada por teclado: las teclas son todo o nada, el volante no. */
  private smoothedSteer = 0;
  private detach: (() => void) | null = null;
  /** Mando virtual externo (telefono). Si existe, manda sobre el teclado. */
  private externalInput: InputState | null = null;
  private externalStamp = 0;
  /**
   * Controles tactiles en pantalla, para jugar en el propio movil.
   *
   * No usan la via de `externalInput` a proposito. Esa tiene una caducidad de
   * 600 ms porque el telefono manda por red y conviene soltar el acelerador
   * si se corta; estos botones estan en la misma pantalla y no se pueden
   * «cortar», asi que caducarlos obligaria a repetir el estado sin parar para
   * nada. Se mezclan con el teclado como si fueran otra tecla mas, lo que
   * ademas permite probarlos en el PC con el raton sin desconectar nada.
   */
  private touch: TouchInput = { ...TOUCH_NEUTRO };

  constructor(bindings: KeyBindings = DEFAULT_BINDINGS) {
    this.bindings = bindings;
  }

  attach(target: Window = window): void {
    const onKeyDown = (e: KeyboardEvent): void => {
      // No robamos las teclas cuando el jugador escribe en un campo de texto.
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;

      if (!this.pressed.has(e.code)) {
        if (this.bindings.camara.includes(e.code)) this.pendingActions.push('camara');
        if (this.bindings.pausa.includes(e.code)) this.pendingActions.push('pausa');
      }
      this.pressed.add(e.code);

      // Evitar que las flechas y el espacio hagan scroll de la pagina.
      //
      // El espacio ademas "pulsa" el boton que tenga el foco. Si vienes de
      // darle a ¡A CORRER! con el raton, ese boton sigue enfocado, y el primer
      // derrape reiniciaria la carrera. preventDefault lo corta, y ademas le
      // quitamos el foco al boton para que no vuelva a pasar.
      if (
        e.code.startsWith('Arrow') ||
        e.code === 'Space' ||
        e.code === 'Enter' ||
        this.bindings.acelerar.includes(e.code) ||
        this.bindings.frenar.includes(e.code)
      ) {
        e.preventDefault();
        if (el instanceof HTMLElement && el.tagName === 'BUTTON') el.blur();
      }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      this.pressed.delete(e.code);
    };
    const onBlur = (): void => {
      // Si la ventana pierde el foco, soltamos todo: si no, el kart se queda
      // acelerando solo mientras el jugador esta en otra pestana.
      this.pressed.clear();
    };

    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);

    this.detach = () => {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
    };
  }

  dispose(): void {
    this.detach?.();
    this.detach = null;
    this.pressed.clear();
  }

  /** Entrada que llega del telefono. Sustituye al teclado mientras este fresca. */
  /** Estado de los botones en pantalla. `null` los apaga. */
  setTouch(touch: TouchInput | null): void {
    this.touch = touch ? { ...touch } : { ...TOUCH_NEUTRO };
  }

  setExternalInput(input: InputState | null): void {
    this.externalInput = input;
    this.externalStamp = performance.now();
  }

  private anyPressed(codes: string[]): boolean {
    for (const c of codes) if (this.pressed.has(c)) return true;
    return false;
  }

  /** Lee el primer mando conectado, si hay alguno. */
  private readGamepad(): Partial<InputState> | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const axisX = pad.axes[0] ?? 0;
      const deadzone = 0.12;
      const steer = Math.abs(axisX) > deadzone ? axisX : 0;
      // Disposicion estandar: gatillo derecho acelera, izquierdo frena.
      const rt = pad.buttons[7]?.value ?? 0;
      const lt = pad.buttons[6]?.value ?? 0;
      const aButton = pad.buttons[0]?.pressed ?? false;
      return {
        steer,
        throttle: Math.max(rt, aButton ? 1 : 0),
        brake: lt,
        drift: pad.buttons[1]?.pressed ?? false,
        item: pad.buttons[2]?.pressed ?? false,
        nitro: pad.buttons[3]?.pressed ?? false,
      };
    }
    return null;
  }

  /** Calcula el `InputState` de este frame. */
  poll(dt: number): InputState {
    const s = this.state;

    // 1. Telefono, si hay datos recientes.
    if (this.externalInput && performance.now() - this.externalStamp < 600) {
      Object.assign(s, this.externalInput);
      s.respawn = this.externalInput.respawn || this.anyPressed(this.bindings.rescate);
      s.habilidad = this.externalInput.habilidad || this.anyPressed(this.bindings.habilidad);
      return s;
    }

    // 2. Mando de consola.
    const pad = this.readGamepad();

    // 3. Teclado.
    const t = this.touch;
    const left = this.anyPressed(this.bindings.izquierda) || t.izquierda;
    const right = this.anyPressed(this.bindings.derecha) || t.derecha;
    const targetSteer = (right ? 1 : 0) - (left ? 1 : 0);
    // Suavizamos el volante del teclado: sin esto el kart da bandazos.
    const steerSpeed = targetSteer === 0 ? 9 : 6;
    this.smoothedSteer += (targetSteer - this.smoothedSteer) * clamp(steerSpeed * dt, 0, 1);
    if (Math.abs(this.smoothedSteer) < 0.002) this.smoothedSteer = 0;

    // El volante tactil continuo (deslizar el dedo) manda sobre los botones,
    // porque quien desliza quiere dosificar el giro, no ir a tope.
    const direccionTactil = t.volante !== 0 ? t.volante : null;
    s.steer = clamp(
      pad?.steer ? pad.steer : (direccionTactil ?? this.smoothedSteer),
      -1,
      1,
    );
    s.throttle = Math.max(
      pad?.throttle ?? 0,
      this.anyPressed(this.bindings.acelerar) ? 1 : 0,
      t.acelerar ? 1 : 0,
    );
    s.brake = Math.max(
      pad?.brake ?? 0,
      this.anyPressed(this.bindings.frenar) ? 1 : 0,
      t.frenar ? 1 : 0,
    );
    s.drift = (pad?.drift ?? false) || this.anyPressed(this.bindings.derrape) || t.derrape;
    s.item = (pad?.item ?? false) || this.anyPressed(this.bindings.objeto) || t.objeto;
    s.nitro = (pad?.nitro ?? false) || this.anyPressed(this.bindings.nitro) || t.nitro;
    s.respawn = this.anyPressed(this.bindings.rescate) || t.rescate;
    s.habilidad = this.anyPressed(this.bindings.habilidad) || t.habilidad;

    return s;
  }

  /** Acciones de una sola pulsacion ocurridas desde la ultima llamada. */
  drainActions(): GameAction[] {
    if (this.pendingActions.length === 0) return [];
    const out = this.pendingActions;
    this.pendingActions = [];
    return out;
  }
}
