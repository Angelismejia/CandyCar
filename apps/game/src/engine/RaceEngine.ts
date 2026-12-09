/**
 * El motor de carrera: une fisica, render, camara, efectos y entradas.
 *
 * Decision de arquitectura importante: React NO se entera de cada frame.
 * El bucle de juego corre aqui, imperativo, a 60 fps; cada ~100 ms publica una
 * foto del estado (`HudSnapshot`) y solo entonces React vuelve a pintar el HUD.
 * Si el HUD se redibujara 60 veces por segundo con React, el recolector de
 * basura y el diffing del DOM se comerian el presupuesto de frame.
 */

import * as THREE from 'three';
import {
  MS_TO_KMH,
  getCharacter,
  getTrack,
  getTrackGeometry,
  hashString,
  type CharacterId,
  type Difficulty,
  type InputState,
  type ItemId,
  type RacePhase,
  type TrackId,
} from '@candy-car/shared';
import { RaceSimulation, type RacerSetup } from '@candy-car/physics';

import { buildTrackVisual, type TrackVisual } from '../three/trackMesh.js';
import { buildEnvironment, type EnvironmentHandle } from '../three/environment.js';
import { KartModel } from '../three/kart.js';
import { ParticleSystem, SpeedLines } from '../three/effects.js';
import { PickupsVisual } from '../three/pickupsMesh.js';
import { ObstaclesVisual } from '../three/obstaclesMesh.js';
import { ChaseCamera, type CameraMode } from '../three/camera.js';
import { InputManager, type TouchInput } from '../input/localInput.js';
import type { CarreraOnline, CorredorOnline } from '../net/carreraOnline.js';
import type { LapGhost } from '../util.js';
import { SonidoCarrera } from './sonido.js';
import { PRESETS, type Calidad } from './calidad.js';

export interface MinimapPoint {
  x: number;
  y: number;
}

export interface StandingRow {
  racerId: string;
  name: string;
  characterId: string;
  position: number;
  lap: number;
  finished: boolean;
  isPlayer: boolean;
  color: string;
}

/** Un corredor tal y como lo necesita el motor para dibujar. */
interface VistaCorredor {
  id: string;
  name: string;
  kind: 'humano' | 'bot';
  characterId: string;
  kartColor: number;
  state: import('@candy-car/shared').VehicleState;
  projection: import('@candy-car/shared').TrackProjection;
  lap: number;
  position: number;
  coins: number;
  finished: boolean;
  maxSpeed: number;
  item: ItemId | null;
}

export interface HudSnapshot {
  phase: RacePhase;
  countdown: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  speedKmh: number;
  raceTimeMs: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  nitro: number;
  driftCharge: number;
  boosting: boolean;
  screenSplatter: number;
  wrongWay: boolean;
  offRoad: boolean;
  cameraMode: CameraMode;
  /** Objeto que lleva el jugador, o null. */
  item: ItemId | null;
  /** Monedas recogidas en esta carrera. */
  coins: number;
  /** true mientras el escudo esté activo. */
  shield: boolean;
  /** Habilidad del piloto: cómo se llama y si se puede usar ya. */
  habilidad: { nombre: string; lista: boolean; activa: boolean; recarga: number };
  /**
   * Modo fiesta: lo justo de cada jugador local, en orden de vista.
   *
   * Con un solo jugador va vacio y el HUD de siempre no cambia. Con varios,
   * cada vista pinta encima su propia esquina: el HUD grande solo sabe del
   * primero y en pantalla partida mentiria a los demas.
   */
  locales: { id: string; name: string; position: number; lap: number; speedKmh: number }[];
  standings: StandingRow[];
  /** Posiciones normalizadas 0..1 para el minimapa. */
  blips: { x: number; y: number; color: string; isPlayer: boolean }[];
  fps: number;
}

/** Un jugador sentado delante de esta misma pantalla. */
export interface JugadorLocal {
  /** Coincide con el hueco de mando del servidor: `jugador-1`, `jugador-2`… */
  id: string;
  name: string;
  characterId: CharacterId;
  kartColor: number;
}

export interface RaceEngineOptions {
  trackId: TrackId;
  laps: number;
  playerName: string;
  playerCharacter: CharacterId;
  playerKartColor: number;
  /**
   * Modo fiesta: varias personas en una pantalla, cada una con su mando.
   *
   * Si no viene, se juega como siempre: un solo corredor local, que es el
   * caso de todos los demas modos. Si viene, se crea un corredor por cada
   * uno y la pantalla se parte en tantas vistas como jugadores.
   */
  localPlayers?: JugadorLocal[];
  botCount: number;
  difficulty: Difficulty;
  /** Modo libre y entrenamiento arrancan sin cuenta atras. */
  skipCountdown?: boolean;
  /** Personajes que usaran los bots, en orden. */
  botCharacters?: CharacterId[];
  /** Fantasma local de la mejor vuelta, usado por contrarreloj. */
  ghost?: LapGhost | null;
  /** Nivel de detalle del render local. */
  quality?: Calidad;
  sfxVolume?: number;
  /**
   * Carrera online ya montada. Si viene, el motor no simula nada por su
   * cuenta: la verdad la pone el servidor y aquí solo se predice el kart
   * propio y se dibuja a los demás.
   */
  online?: CarreraOnline;
}

const BOT_NAMES = [
  'Lola',
  'Rafa',
  'Nina',
  'Teo',
  'Bebo',
  'Yari',
  'Kiko',
  'Dani',
  'Mia',
  'Juancho',
];

export class RaceEngine {
  readonly simulation: RaceSimulation;
  readonly playerId = 'jugador-1';
  /**
   * Quien juega en esta pantalla, en orden de vista.
   *
   * Con un solo jugador es `['jugador-1']` y todo funciona como antes. El
   * HUD de React y la camara siguen a `playerIds[0]`.
   */
  readonly playerIds: string[];

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private hudScene = new THREE.Scene();
  private hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** Una camara por jugador local: cada vista sigue a su kart. */
  private chases: ChaseCamera[] = [];

  /**
   * La camara del jugador 1.
   *
   * El HUD de React, el modo de camara y las sacudidas de los demas sitios
   * hablan de «la camara» en singular porque hasta ahora solo habia una. Con
   * modo fiesta sigue habiendo una principal: la del primero.
   */
  private get chase(): ChaseCamera {
    return this.chases[0]!;
  }

  /** La camara de un corredor, si es uno de los que juegan aqui. */
  private camaraDe(racerId: string | undefined): ChaseCamera | null {
    if (!racerId) return null;
    const i = this.playerIds.indexOf(racerId);
    return i >= 0 ? (this.chases[i] ?? null) : null;
  }

  /**
   * Como se reparte la pantalla.
   *
   * Dos jugadores van uno encima del otro y no lado a lado: en una carrera
   * importa ver lejos hacia delante, y partir en vertical deja dos vistas
   * estrechas donde no se ve venir nada. De tres en adelante, cuadrantes.
   *
   * Devuelve [x, y, ancho, alto] en pixeles, con el origen abajo a la
   * izquierda, que es como los quiere WebGL.
   */
  private vistas(w: number, h: number): [number, number, number, number][] {
    const n = this.playerIds.length;
    if (n <= 1) return [[0, 0, w, h]];
    if (n === 2) {
      return [
        [0, Math.floor(h / 2), w, Math.ceil(h / 2)],
        [0, 0, w, Math.floor(h / 2)],
      ];
    }
    const mw = Math.floor(w / 2);
    const mh = Math.floor(h / 2);
    const cuadrantes: [number, number, number, number][] = [
      [0, mh, mw, h - mh],
      [mw, mh, w - mw, h - mh],
      [0, 0, mw, mh],
      [mw, 0, w - mw, mh],
    ];
    return cuadrantes.slice(0, n);
  }
  /** Entradas que llegan de los moviles, por hueco de mando. */
  private entradasMando = new Map<string, TouchInput | null>();
  private trackVisual: TrackVisual;
  private environment: EnvironmentHandle;
  /** Su tope depende del preset de calidad, asi que se crea en el constructor. */
  private readonly particles: ParticleSystem;
  private pickups: PickupsVisual;
  private obstacles: ObstaclesVisual;
  private speedLines = new SpeedLines();
  private karts = new Map<string, KartModel>();
  private input = new InputManager();
  /**
   * Los sonidos de la carrera.
   *
   * Se crea aqui pero no suena hasta que empieza la carrera: el navegador
   * bloquea el audio hasta que el jugador toca algo.
   */
  private readonly sonido: SonidoCarrera;
  private readonly heardObstacleHits = new Set<string>();
  private ghostModel: THREE.Group | null = null;

  private rafId = 0;
  private lastTime = 0;
  private running = false;
  private paused = false;
  private hudTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fps = 60;
  private driftSparkTimer = 0;

  /** Limites del circuito para normalizar el minimapa. */
  private bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly minimapPath: MinimapPoint[];

  private hudListeners = new Set<(s: HudSnapshot) => void>();
  private finishListeners = new Set<() => void>();
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private options: RaceEngineOptions,
  ) {
    const trackDef = getTrack(options.trackId);
    const track = getTrackGeometry(trackDef);
    this.sonido = new SonidoCarrera(options.sfxVolume ?? 0.8);

    // --- Pilotos --------------------------------------------------------
    // Sin modo fiesta hay un unico jugador local, que es el caso de siempre.
    const locales: JugadorLocal[] =
      options.localPlayers && options.localPlayers.length > 0
        ? options.localPlayers
        : [
            {
              id: this.playerId,
              name: options.playerName,
              characterId: options.playerCharacter,
              kartColor: options.playerKartColor,
            },
          ];
    this.playerIds = locales.map((j) => j.id);

    const racers: RacerSetup[] = locales.map((j) => ({
      id: j.id,
      name: j.name,
      kind: 'humano' as const,
      characterId: j.characterId,
      kartColor: j.kartColor,
      difficulty: options.difficulty,
    }));
    const botChars: CharacterId[] =
      options.botCharacters && options.botCharacters.length > 0
        ? options.botCharacters
        : (['mandy', 'andy', 'caily', 'luna', 'sol', 'candy', 'mandy'] as CharacterId[]);
    for (let i = 0; i < options.botCount; i++) {
      racers.push({
        id: `bot-${i + 1}`,
        name: BOT_NAMES[i % BOT_NAMES.length]!,
        kind: 'bot',
        characterId: botChars[i % botChars.length]!,
        kartColor: (i + 1) % 4,
        difficulty: options.difficulty,
      });
    }

    this.simulation = new RaceSimulation({
      trackId: options.trackId,
      laps: options.laps,
      racers,
      seed: hashString(options.trackId) + racers.length,
      skipCountdown: options.skipCountdown,
    });

    // --- Render ----------------------------------------------------------
    const quality: Calidad = options.quality ?? 'alto';
    // Todo lo que cambia la calidad sale de aqui: la tabla esta en
    // `calidad.ts` y lleva los numeros medidos al lado.
    const preset = PRESETS[quality];
    this.particles = new ParticleSystem(preset.particulas);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: preset.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
    this.renderer.shadowMap.enabled = preset.sombras > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;

    // Una camara por vista. El reparto de la pantalla decide la proporcion de
    // cada una, asi que el aspecto real se ajusta en `resize`.
    const aspectoInicial = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
    this.chases = this.playerIds.map(() => new ChaseCamera(aspectoInicial));
    // `handleResize` corre enseguida y es quien fija de verdad la lejania de
    // cada camara; esto solo evita un primer fotograma con la proporcion mal.


    this.trackVisual = buildTrackVisual(track);
    this.scene.add(this.trackVisual.group);
    this.environment = buildEnvironment(this.scene, track, {
      sombras: preset.sombras,
      decorado: preset.decorado,
    });
    this.scene.add(this.particles.points);

    // Cajas de objeto, monedas y obstáculos.
    this.pickups = new PickupsVisual(this.simulation.cajas, this.simulation.monedas);
    this.scene.add(this.pickups.group);
    this.obstacles = new ObstaclesVisual(this.simulation.track, this.simulation.trackObstacles);
    this.scene.add(this.obstacles.group);
    this.hudScene.add(this.speedLines.mesh);

    // --- Karts ------------------------------------------------------------
    for (const racer of this.vista()) {
      const character = getCharacter(racer.characterId);
      const model = new KartModel(character, racer.kartColor);
      this.scene.add(model.group);
      this.karts.set(racer.id, model);
    }
    if (options.ghost && options.ghost.points.length > 1) {
      this.ghostModel = this.createGhostModel();
      this.scene.add(this.ghostModel);
    }

    // --- Minimapa ---------------------------------------------------------
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of track.samples) {
      minX = Math.min(minX, s.position.x);
      maxX = Math.max(maxX, s.position.x);
      minZ = Math.min(minZ, s.position.z);
      maxZ = Math.max(maxZ, s.position.z);
    }
    this.bounds = { minX, maxX, minZ, maxZ };
    const step = Math.max(1, Math.floor(track.samples.length / 160));
    this.minimapPath = [];
    for (let i = 0; i < track.samples.length; i += step) {
      const s = track.samples[i]!;
      this.minimapPath.push(this.normalise(s.position.x, s.position.z));
    }

    this.input.attach();
    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(canvas);

    /*
      Al girar el telefono hay que volver a medir, y mas de una vez.

      El ResizeObserver de arriba deberia bastar, y en el escritorio basta.
      En el movil no: al girar, el navegador reacomoda la barra de direcciones
      y la suya propia durante varias decimas, y las primeras medidas que da
      son las de antes de girar. El lienzo se quedaba con el tamano del movil
      de pie —estrecho y alto— dentro de una pantalla ya tumbada, que es
      exactamente «se ve la pantalla muy pequena y no veo la pista».

      Asi que se vuelve a medir tambien al girar y al cambiar el viewport
      visible, y ademas en diferido: la medida buena es la ultima, no la
      primera. `visualViewport` es el que avisa de verdad cuando la barra
      aparece o se esconde; `orientationchange` cubre los navegadores que no
      lo traen.
    */
    this.remedir = () => {
      this.handleResize();
      for (const ms of [120, 350, 700]) {
        window.setTimeout(() => this.handleResize(), ms);
      }
    };
    window.addEventListener('orientationchange', this.remedir);
    window.visualViewport?.addEventListener('resize', this.remedir);
  }

  /** Vuelve a medir la pantalla al girar el movil. Ver el constructor. */
  private readonly remedir: () => void;

  private normalise(x: number, z: number): MinimapPoint {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const spanX = Math.max(maxX - minX, 1);
    const spanZ = Math.max(maxZ - minZ, 1);
    const span = Math.max(spanX, spanZ);
    // Mismo divisor en los dos ejes: el circuito no sale deformado.
    return {
      x: (x - minX) / span + (1 - spanX / span) / 2,
      y: (z - minZ) / span + (1 - spanZ / span) / 2,
    };
  }

  private handleResize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    // Cada camara toma la proporcion de su trozo de pantalla, no la del
    // lienzo entero: si no, media pantalla sale estirada.
    const vistas = this.vistas(w, h);
    for (const [i, camara] of this.chases.entries()) {
      const vista = vistas[i] ?? vistas[0]!;
      camara.resize(vista[2] / Math.max(vista[3], 1));
    }
  }

  private createGhostModel(): THREE.Group {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color: '#b9f3ff', transparent: true, opacity: 0.42, depthWrite: false });
    const car = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 2.35), material);
    car.position.y = 0.42;
    group.add(car);
    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.24, 0.75),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.56, depthWrite: false }),
    );
    nose.position.set(0, 0.64, 0.54);
    group.add(nose);
    const wheelMaterial = new THREE.MeshBasicMaterial({ color: '#a9d5e8', transparent: true, opacity: 0.48, depthWrite: false });
    for (const x of [-0.82, 0.82]) {
      for (const z of [-0.72, 0.72]) {
        const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.36, 0.55), wheelMaterial);
        wheel.position.set(x, 0.18, z);
        group.add(wheel);
      }
    }
    group.traverse((object) => { object.frustumCulled = false; });
    return group;
  }

  private updateGhost(raceTimeMs: number): void {
    const ghost = this.options.ghost;
    const model = this.ghostModel;
    if (!ghost || !model || ghost.points.length < 2) return;
    if (this.simulation.phase === 'terminada') {
      model.visible = false;
      return;
    }
    model.visible = true;
    const time = Math.max(0, raceTimeMs) % ghost.lapMs;
    let nextIndex = ghost.points.findIndex((point) => point.tMs >= time);
    if (nextIndex < 0) nextIndex = ghost.points.length - 1;
    const next = ghost.points[nextIndex]!;
    const previous = ghost.points[Math.max(0, nextIndex - 1)]!;
    const f = THREE.MathUtils.clamp((time - previous.tMs) / Math.max(1, next.tMs - previous.tMs), 0, 1);
    const deltaYaw = Math.atan2(Math.sin(next.yaw - previous.yaw), Math.cos(next.yaw - previous.yaw));
    model.position.set(
      THREE.MathUtils.lerp(previous.x, next.x, f),
      THREE.MathUtils.lerp(previous.y, next.y, f),
      THREE.MathUtils.lerp(previous.z, next.z, f),
    );
    model.rotation.y = previous.yaw + deltaYaw * f;
  }

  onHud(cb: (s: HudSnapshot) => void): () => void {
    this.hudListeners.add(cb);
    return () => this.hudListeners.delete(cb);
  }

  onFinish(cb: () => void): () => void {
    this.finishListeners.add(cb);
    return () => this.finishListeners.delete(cb);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setCameraMode(mode: CameraMode): void {
    this.chase.setMode(mode);
  }

  /**
   * Entrada que llega de fuera del teclado (el volante del telefono).
   *
   * El motor no sabe nada de WebSockets: alguien de fuera le pasa un
   * `InputState` y ya. Por eso el mismo motor sirve para teclado, mando de
   * consola, telefono y, en el Hito 3, para las entradas que llegan por red.
   */
  /** Botones en pantalla para jugar en el propio movil. */
  setTouch(touch: TouchInput | null): void {
    this.input.setTouch(touch);
  }

  /**
   * Entrada que llega de un movil.
   *
   * El hueco de mando (`jugador-1`, `jugador-2`…) es el mismo identificador
   * que lleva el corredor, asi que basta con guardarla bajo su nombre y en
   * cada fotograma se le da a quien toca. Antes solo se atendia al jugador 1
   * y lo que mandaban los demas moviles se tiraba.
   */
  setExternalInput(input: InputState | null, slotId = this.playerId): void {
    this.entradasMando.set(slotId, input as unknown as TouchInput | null);
    // El jugador 1 ademas comparte el teclado de esta maquina.
    if (slotId === this.playerId) this.input.setExternalInput(input);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const loop = (now: number): void => {
      if (!this.running) return;
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;
      this.frame(dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  /**
   * Vista uniforme de los corredores.
   *
   * El motor dibuja igual una carrera local que una online; lo único que
   * cambia es de dónde salen los datos. Esta función los normaliza para que
   * el resto del código no tenga que preguntarse en qué modo está.
   */
  private vista(): VistaCorredor[] {
    const online = this.options.online;
    if (online) {
      return online.corredores.map((c: CorredorOnline) => ({
        id: c.id,
        name: c.name,
        kind: c.kind,
        characterId: c.characterId,
        kartColor: c.kartColor,
        state: c.sim.state,
        projection: c.sim.projection,
        lap: c.lap,
        position: c.position,
        coins: c.coins,
        finished: c.terminado,
        maxSpeed: c.tuning.maxSpeed,
        item: null,
      }));
    }
    return this.simulation.racers.map((r) => ({
      id: r.setup.id,
      name: r.setup.name,
      kind: r.setup.kind,
      characterId: r.setup.characterId,
      kartColor: r.setup.kartColor,
      state: r.sim.state,
      projection: r.sim.projection,
      lap: r.progress.lap,
      position: r.progress.position,
      coins: r.progress.coins,
      finished: r.progress.finished,
      maxSpeed: r.tuning.maxSpeed,
      item: r.item,
    }));
  }

  private player(): VistaCorredor {
    const v = this.vista();
    return v.find((c) => c.id === this.playerId) ?? v[0]!;
  }

  /** Un corredor concreto por su id, para seguirlo con su camara. */
  private corredorDe(id: string): VistaCorredor | null {
    return this.vista().find((c) => c.id === id) ?? null;
  }

  /** Fase, cuenta atrás y cronómetro, vengan de donde vengan. */
  private reloj(): { phase: RacePhase; countdown: number; raceTimeMs: number; elapsed: number } {
    const o = this.options.online;
    if (o) {
      return { phase: o.fase, countdown: o.cuenta, raceTimeMs: o.raceTimeMs, elapsed: o.elapsed };
    }
    const s = this.simulation;
    return {
      phase: s.phase,
      countdown: s.countdown,
      raceTimeMs: s.raceTimeMs,
      elapsed: s.elapsed,
    };
  }

  private frame(dt: number): void {
    // --- Acciones de una pulsacion -------------------------------------
    for (const action of this.input.drainActions()) {
      if (action === 'camara') this.chase.cycleMode();
      if (action === 'pausa') this.paused = !this.paused;
    }

    const player = this.player();

    const online = this.options.online;

    if (!this.paused) {
      // El jugador 1 lleva el teclado de esta maquina (y su movil, si lo
      // emparejo). Del segundo en adelante solo mandan sus moviles.
      const input = this.input.poll(dt);
      if (online) {
        // Online: la verdad la pone el servidor. Aquí solo se predice.
        online.avanzar(dt, input);
      } else {
        this.simulation.setInput(this.playerId, input);
        for (let i = 1; i < this.playerIds.length; i++) {
          const id = this.playerIds[i]!;
          const mando = this.entradasMando.get(id);
          if (mando) this.simulation.setInput(id, mando as unknown as InputState);
        }
        this.simulation.advance(dt);
        this.handleEvents();
      }
    }

    const time = this.reloj().raceTimeMs / 1000;
    this.updateGhost(time * 1000);
    if (online) this.playOnlineObstacleImpacts(online);

    // --- Modelos 3D -------------------------------------------------------
    for (const racer of this.vista()) {
      const model = this.karts.get(racer.id);
      if (!model) continue;
      model.update(racer.state, dt, time);
      if (!this.paused) this.emitEffects(racer, dt);
    }

    // --- Camara y efectos de pantalla --------------------------------------
    for (const [i, camara] of this.chases.entries()) {
      const suyo = i === 0 ? player : this.corredorDe(this.playerIds[i]!) ?? player;
      camara.update(suyo.state, dt, suyo.maxSpeed);
    }
    // El entorno se coloca una vez, alrededor de la vista principal: es
    // decorado lejano y repetirlo por vista no cambiaria lo que se ve.
    this.environment.update(dt, time, this.chase.camera.position);
    this.pickups.update(
      time,
      online ? online.peligros : this.simulation.peligros,
      online ? { cajas: online.cajasOcultas, monedas: online.monedasOcultas } : undefined,
    );
    this.obstacles.update(time);
    this.particles.update(dt);

    const speedRatio = Math.abs(player.state.speed) / player.maxSpeed;
    const boostExtra = player.state.boostTime > 0 ? 0.45 : 0;
    this.speedLines.update(Math.max(0, speedRatio - 0.62) * 2.2 + boostExtra, time);

    /*
      Motor y derrape, al dia.

      Se le pasa el kart del jugador 1 aunque en modo fiesta haya cuatro en
      pantalla: salen todos por el mismo altavoz, y cuatro motores sonando a
      la vez no se distinguen, solo hacen ruido. En pausa se callan dejando
      la velocidad a cero, que ademas suena a que el kart se para.
    */
    this.sonido.actualizar({
      velocidad: this.paused ? 0 : Math.abs(player.state.speed),
      velocidadMaxima: player.maxSpeed,
      derrapando: !this.paused && player.state.drifting,
      fuera: player.state.offRoad,
    });

    // --- Dibujar -----------------------------------------------------------
    this.renderer.clear();

    /*
      El lienzo entero, en pixeles CSS. Ojo con las unidades: aqui estuvo el
      fallo que dejo el juego injugable en el telefono tres dias.

      `setViewport` de three.js recibe pixeles CSS y los multiplica el solo
      por el pixelRatio. `canvas.width`, en cambio, YA viene multiplicado:
      `setSize` lo calcula como ancho x pixelRatio. Pasarle `canvas.width`
      lo multiplica dos veces, asi que la vista sale pixelRatio AL CUADRADO
      mas grande que el lienzo.

      En un ordenador el pixelRatio es 1 y uno al cuadrado es uno: no se
      nota absolutamente nada, y por eso paso las pruebas. En un telefono es
      2, o sea cuatro veces de mas en cada lado, y el origen de la vista en
      OpenGL es la esquina de ABAJO A LA IZQUIERDA: lo que se veia era ese
      cuadrante de una imagen ampliada al cuadruple. De ahi los tres
      sintomas a la vez —todo muy cerca, el kart fuera de cuadro porque
      estaba en el centro de la imagen de verdad, y las lineas de fuga
      torcidas porque se mira el borde del encuadre, no el centro.
    */
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;

    if (this.chases.length === 1) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.render(this.scene, this.chase.camera);
    } else {
      // Pantalla partida: una pasada por jugador, recortada a su trozo.
      // `setScissor` evita que cada pasada borre o pinte fuera de su vista.
      const vistas = this.vistas(w, h);
      this.renderer.setScissorTest(true);
      for (const [i, camara] of this.chases.entries()) {
        const [x, y, vw, vh] = vistas[i] ?? vistas[0]!;
        this.renderer.setViewport(x, y, vw, vh);
        this.renderer.setScissor(x, y, vw, vh);
        this.renderer.render(this.scene, camara.camera);
      }
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
    }
    this.renderer.clearDepth();
    this.renderer.render(this.hudScene, this.hudCamera);

    // --- Medir fps y publicar el HUD ---------------------------------------
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fps = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.publishHud();
      if (online && online.fase === 'terminada') {
        for (const cb of this.finishListeners) cb();
      }
    }
  }

  private handleEvents(): void {
    for (const ev of this.simulation.drainEvents()) {
      const isPlayer = ev.racerId === this.playerId;
      switch (ev.type) {
        case 'mini-turbo':
        case 'turbo':
          this.camaraDe(ev.racerId)?.addShake(0.25);
          if (isPlayer) this.sonido.reproducir('turbo');
          break;
        case 'habilidad':
          this.camaraDe(ev.racerId)?.addShake(0.3);
          this.reventar(ev.racerId, '#ffd84d');
          if (isPlayer) this.sonido.reproducir('habilidad');
          break;
        case 'aterrizaje':
          this.camaraDe(ev.racerId)?.addShake(0.4);
          if (isPlayer) this.sonido.reproducir('aterrizaje');
          break;
        case 'golpe':
          this.camaraDe(ev.racerId)?.addShake(0.85);
          this.reventar(ev.racerId, '#ffffff');
          if (isPlayer) this.sonido.reproducir('golpe');
          break;
        case 'escudo-roto':
          this.reventar(ev.racerId, '#4de3ff');
          if (isPlayer) this.sonido.reproducir('escudo');
          break;
        case 'objeto-recogido':
          this.reventar(ev.racerId, '#ff7ab8');
          if (isPlayer) this.sonido.reproducir('objetoCogido');
          break;
        case 'objeto-usado':
          if (isPlayer) this.sonido.reproducir('objetoUsado');
          break;
        case 'menta-recogida':
          this.reventar(ev.racerId, '#8cf2b2');
          this.camaraDe(ev.racerId)?.addShake(0.12);
          if (isPlayer) this.sonido.reproducir('moneda');
          break;
        /*
          La cuenta atras y la salida suenan para todos, no solo para el
          jugador: en modo fiesta hay cuatro karts en la misma pantalla y
          una sola salida.
        */
        case 'cuenta-atras':
          this.sonido.reproducir('cuenta');
          break;
        case 'salida':
          this.sonido.reproducir('salida');
          // El motor arranca aqui y no al crear la carrera: para entonces
          // el jugador ya ha tocado la pantalla y el navegador deja sonar.
          this.sonido.arrancarMotor();
          break;
        case 'obstaculo-golpe':
          this.reventar(ev.racerId, '#ffd078');
          this.sonido.reproducir('obstaculo');
          this.camaraDe(ev.racerId)?.addShake(0.32);
          break;
        case 'meta':
          /*
            En modo fiesta se espera a que lleguen TODOS los de esta
            pantalla. Con la condicion de antes —solo el jugador 1— la
            carrera se cerraba en cuanto cruzaba el primero y a los otros
            tres se les cortaba a media vuelta.

            Con un solo jugador se comporta igual que siempre: la lista
            tiene un nombre y basta con que acabe el.
          */
          if (ev.racerId && this.playerIds.includes(ev.racerId)) {
            this.sonido.reproducir('meta');
            const hanLlegadoTodos = this.playerIds.every((id) => this.corredorDe(id)?.finished);
            if (hanLlegadoTodos) {
              for (const cb of this.finishListeners) cb();
            }
          }
          break;
        default:
          break;
      }
    }
    if (this.simulation.phase === 'terminada') {
      for (const cb of this.finishListeners) cb();
    }
  }

  private playOnlineObstacleImpacts(online: CarreraOnline): void {
    for (const hit of online.obstacleHits) {
      const key = `${hit.racerIndex}:${hit.obstacleId}:${hit.timeMs}`;
      if (this.heardObstacleHits.has(key)) continue;
      this.heardObstacleHits.add(key);
      const racer = this.vista()[hit.racerIndex];
      if (!racer) continue;
      this.reventar(racer.id, '#ffd078');
      this.sonido.reproducir('obstaculo');
      this.camaraDe(racer.id)?.addShake(0.32);
    }
    if (this.heardObstacleHits.size > 256) this.heardObstacleHits.clear();
  }

  /** Estallido de partículas sobre un kart: golpes, escudos, recogidas. */
  private reventar(racerId: string | undefined, color: string): void {
    if (!racerId) return;
    const racer = this.vista().find((c) => c.id === racerId);
    if (!racer) return;
    const p = racer.state.position;
    const c = new THREE.Color(color);
    for (let i = 0; i < 14; i++) {
      this.particles.spawn(p.x, p.y + 1, p.z, 'golpe', { color: c });
    }
  }

  /** Chispas de derrape, polvo de tierra y fuego del turbo. */
  private emitEffects(racer: VistaCorredor, dt: number): void {
    const st = racer.state;
    const model = this.karts.get(racer.id);
    if (!model) return;

    const backX = st.position.x - Math.sin(st.yaw) * 1.2;
    const backZ = st.position.z - Math.cos(st.yaw) * 1.2;
    const rightX = Math.cos(st.yaw);
    const rightZ = -Math.sin(st.yaw);

    // Chispas de derrape: el color indica cuanto mini-turbo llevas cargado.
    if (st.drifting && !st.airborne) {
      this.driftSparkTimer += dt;
      if (this.driftSparkTimer > 0.016) {
        this.driftSparkTimer = 0;
        const color =
          st.driftCharge > 0.85
            ? new THREE.Color('#7cc8ff')
            : st.driftCharge > 0.45
              ? new THREE.Color('#ffd166')
              : new THREE.Color('#fff0f7');
        for (const side of [-1, 1]) {
          this.particles.spawn(
            backX + rightX * side * 0.85,
            st.position.y + 0.18,
            backZ + rightZ * side * 0.85,
            'chispa',
            { color, vx: -rightX * side * 2.5, vz: -rightZ * side * 2.5 },
          );
        }
      }
    }

    // Polvo al pisar fuera del asfalto.
    if (st.offRoad && Math.abs(st.speed) > 5 && !st.airborne && Math.random() < 0.6) {
      this.particles.spawn(backX, st.position.y + 0.1, backZ, 'polvo', {
        vy: 1.2,
      });
    }

    // Fuego del turbo.
    if (st.boostTime > 0 && Math.random() < 0.9) {
      this.particles.spawn(
        backX - Math.sin(st.yaw) * 0.4,
        st.position.y + 0.45,
        backZ - Math.cos(st.yaw) * 0.4,
        'turbo',
        {
          vx: -Math.sin(st.yaw) * 6,
          vz: -Math.cos(st.yaw) * 6,
        },
      );
    }
  }

  private publishHud(): void {
    const corredores = this.vista();
    const player = this.player();
    const st = player.state;
    const { phase, countdown, raceTimeMs } = this.reloj();

    const standings: StandingRow[] = [...corredores]
      .sort((a, b) => a.position - b.position)
      .map((r) => {
        const character = getCharacter(r.characterId);
        return {
          racerId: r.id,
          name: r.name,
          characterId: r.characterId,
          position: r.position,
          lap: r.lap,
          finished: r.finished,
          isPlayer: r.id === this.playerId,
          color: character.kartColors[r.kartColor % character.kartColors.length]!,
        };
      });

    const blips = corredores.map((r) => {
      const p = this.normalise(r.state.position.x, r.state.position.z);
      const character = getCharacter(r.characterId);
      return {
        x: p.x,
        y: p.y,
        color: character.kartColors[r.kartColor % character.kartColors.length]!,
        isPlayer: r.id === this.playerId,
      };
    });

    // Los tiempos por vuelta solo existen en la simulación local; online los
    // manda el servidor al terminar.
    const propio = this.options.online ? null : this.simulation.getRacer(this.playerId);
    const lapTimes = propio?.progress.lapTimes ?? [];

    const snapshot: HudSnapshot = {
      phase,
      countdown,
      position: player.position,
      totalRacers: corredores.length,
      lap: Math.min(player.lap, this.simulation.laps),
      totalLaps: this.simulation.laps,
      speedKmh: Math.max(0, st.speed * MS_TO_KMH),
      raceTimeMs,
      lastLapMs: lapTimes.length > 0 ? lapTimes[lapTimes.length - 1]! : null,
      bestLapMs: propio?.progress.bestLapTime ?? null,
      nitro: st.nitro,
      driftCharge: st.drifting ? st.driftCharge : 0,
      boosting: st.boostTime > 0,
      screenSplatter: Math.min(1, st.screenSplatterTime / 0.55),
      wrongWay: this.isWrongWay(player),
      offRoad: st.offRoad,
      cameraMode: this.chase.mode,
      item: player.item,
      coins: player.coins,
      shield: st.shieldTime > 0,
      habilidad: {
        nombre: getCharacter(this.options.playerCharacter).ability.name,
        lista: st.habilidadRecarga <= 0 && st.habilidadTime <= 0,
        activa: st.habilidadTime > 0,
        // 0..1 de recarga consumida, para pintar la barra llenándose.
        recarga: Math.max(
          0,
          Math.min(
            1,
            1 -
              st.habilidadRecarga /
                Math.max(1, getCharacter(this.options.playerCharacter).ability.cooldown),
          ),
        ),
      },
      standings,
      blips,
      fps: this.fps,
      locales:
        this.playerIds.length < 2
          ? []
          : this.playerIds.map((id, i) => {
              const c = this.corredorDe(id);
              return {
                id,
                name: this.options.localPlayers?.[i]?.name ?? id,
                position: c?.position ?? 0,
                lap: c?.lap ?? 1,
                speedKmh: Math.abs(c?.state.speed ?? 0) * 3.6,
              };
            }),
    };

    for (const cb of this.hudListeners) cb(snapshot);
  }

  private isWrongWay(racer: VistaCorredor): boolean {
    const facing = Math.cos(racer.state.yaw - racer.projection.yaw);
    return facing < -0.35 && racer.state.speed > 4;
  }

  dispose(): void {
    this.stop();
    this.resizeObserver?.disconnect();
    this.input.dispose();
    this.sonido.destruir();
    window.removeEventListener('orientationchange', this.remedir);
    window.visualViewport?.removeEventListener('resize', this.remedir);
    for (const kart of this.karts.values()) kart.dispose();
    this.karts.clear();
    if (this.ghostModel) {
      this.ghostModel.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) material?.dispose();
      });
      this.ghostModel.removeFromParent();
      this.ghostModel = null;
    }
    this.pickups.dispose();
    this.obstacles.dispose();
    this.particles.dispose();
    this.speedLines.dispose();
    this.environment.dispose();
    this.trackVisual.dispose();
    this.trackVisual.group.removeFromParent();
    this.renderer.dispose();
    this.hudListeners.clear();
    this.finishListeners.clear();
  }
}
