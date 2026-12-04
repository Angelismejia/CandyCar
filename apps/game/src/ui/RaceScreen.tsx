/**
 * Pantalla de carrera: el lienzo 3D, el HUD, la pausa y los resultados.
 *
 * El ciclo de vida del motor vive aqui: se crea al montar y se destruye al
 * desmontar. Es importante liberar de verdad (geometrias, materiales, texturas
 * y el contexto WebGL): si no, cada carrera dejaria memoria de GPU colgada y
 * tras unas cuantas el navegador se queda sin contextos.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { getCharacter, getTrack, type RaceResultRow } from '@candy-car/shared';
import { RaceEngine, type HudSnapshot, type RaceEngineOptions } from '../engine/RaceEngine.js';
import { Hud } from './Hud.js';
import { phoneLink } from '../net/phoneLink.js';
import { salaCliente } from '../net/salaCliente.js';
import type { CarreraOnline } from '../net/carreraOnline.js';
import { formatTime, recordRace } from '../util.js';
import { ControlesTactiles, tieneTactil } from './ControlesTactiles.js';
import type { TouchInput } from '../input/localInput.js';

export interface RaceScreenProps {
  options: RaceEngineOptions;
  /** Carrera online en curso. Si viene, manda el servidor. */
  online?: CarreraOnline;
  /** Modo libre: sin vueltas ni resultados, solo conducir. */
  freeRoam?: boolean;
  showFps?: boolean;
  onExit: () => void;
  onRestart: () => void;
}

interface FinishInfo {
  rows: RaceResultRow[];
  nuevoRecordVuelta: boolean;
  nuevoRecordCarrera: boolean;
}

export function RaceScreen({
  options,
  online,
  freeRoam = false,
  showFps = false,
  onExit,
  onRestart,
}: RaceScreenProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const finishedRef = useRef(false);

  const [snapshot, setSnapshot] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [finish, setFinish] = useState<FinishInfo | null>(null);
  const [minimapPath, setMinimapPath] = useState<RaceEngine['minimapPath']>([]);
  /** Nombre del jugador que lleva el volante del telefono, si hay alguno. */
  const [mandoTelefono, setMandoTelefono] = useState<string | null>(null);
  const [dispositivoTactil] = useState(tieneTactil);

  const cambiarControlTactil = useCallback(
    (touch: TouchInput) => engineRef.current?.setTouch(touch),
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new RaceEngine(canvas, { ...options, online });
    engineRef.current = engine;
    setMinimapPath(engine.minimapPath);

    // Gancho de depuracion solo en desarrollo: permite inspeccionar la carrera
    // desde la consola del navegador (window.__candyCar.simulation...).
    // Vite elimina este bloque en la compilacion de produccion.
    if (import.meta.env.DEV) {
      (window as unknown as { __candyCar?: RaceEngine }).__candyCar = engine;
    }

    // --- Volante del teléfono ------------------------------------------
    // El enlace con el servidor vive fuera de React y sobrevive entre
    // pantallas, así que aquí solo nos suscribimos mientras dura la carrera.
    const personaje = getCharacter(options.playerCharacter);
    const offEntradaTelefono = phoneLink.onInput((slotId, input) => {
      if (slotId === engine.playerId) engine.setExternalInput(input);
    });
    const offEstadoTelefono = phoneLink.subscribe((estado) => {
      const hayMando = estado.mandos.has(engine.playerId);
      setMandoTelefono(hayMando ? (estado.mandos.get(engine.playerId)?.nombre ?? null) : null);
      // Sin mando, el teclado vuelve a mandar.
      if (!hayMando) engine.setExternalInput(null);
    });

    // --- Red: instantáneas y resultados oficiales ---------------------
    const offInstantanea = online
      ? salaCliente.onInstantanea((snap) => online.recibir(snap))
      : () => undefined;
    const offResultados = online
      ? salaCliente.onResultados((filas) => {
          if (finishedRef.current) return;
          finishedRef.current = true;
          setFinish({ rows: filas, nuevoRecordVuelta: false, nuevoRecordCarrera: false });
          engine.setPaused(true);
        })
      : () => undefined;

    const offHud = engine.onHud((s) => {
      setSnapshot(s);
      setPaused(engine.isPaused);

      // Telemetría para la pantalla del móvil (10 veces por segundo, que es
      // el ritmo al que el motor publica; más sería gastar batería a cambio
      // de nada perceptible).
      if (phoneLink.hayMando(engine.playerId)) {
        phoneLink.enviarTelemetria(engine.playerId, {
          speedKmh: s.speedKmh,
          position: s.position,
          totalRacers: s.totalRacers,
          lap: s.lap,
          totalLaps: s.totalLaps,
          characterName: personaje.name,
          characterColor: personaje.kartColors[options.playerKartColor % personaje.kartColors.length]!,
          phase: s.phase,
          nitro: s.nitro,
          pingMs: 0,
        });
      }
    });

    const offFinish = engine.onFinish(() => {
      // Online, los resultados los manda el servidor: aquí no se calculan.
      if (finishedRef.current || freeRoam || online) return;
      finishedRef.current = true;

      const rows = engine.simulation.results();
      const mine = rows.find((r) => r.racerId === engine.playerId);
      let nuevoRecordVuelta = false;
      let nuevoRecordCarrera = false;
      if (mine) {
        const result = recordRace(options.trackId, {
          position: mine.position,
          totalTimeMs: mine.totalTime,
          bestLapMs: mine.bestLapTime,
          coins: mine.coins,
        });
        nuevoRecordVuelta = result.nuevoRecordVuelta;
        nuevoRecordCarrera = result.nuevoRecordCarrera;
      }
      setFinish({ rows, nuevoRecordVuelta, nuevoRecordCarrera });
      engine.setPaused(true);
    });

    engine.start();

    // El teclado se escucha en `window`, pero si el foco se queda en el boton
    // del menu anterior el navegador puede interceptar teclas (espacio y enter
    // activan el boton enfocado). Enfocamos el lienzo para que el juego sea
    // quien reciba las pulsaciones desde el primer frame.
    canvas.tabIndex = 0;
    canvas.style.outline = 'none';
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    canvas.focus({ preventScroll: true });
    const refocus = (): void => canvas.focus({ preventScroll: true });
    canvas.addEventListener('pointerdown', refocus);

    return () => {
      canvas.removeEventListener('pointerdown', refocus);
      offEntradaTelefono();
      offEstadoTelefono();
      offInstantanea();
      offResultados();
      offHud();
      offFinish();
      engine.dispose();
      engineRef.current = null;
      finishedRef.current = false;
    };
    // Las opciones de carrera son fijas mientras la pantalla esta montada:
    // para cambiarlas se vuelve al menu y se monta otra carrera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || finish) return;
    engine.setPaused(!engine.isPaused);
    setPaused(engine.isPaused);
  }, [finish]);

  const character = getCharacter(options.playerCharacter);
  const track = getTrack(options.trackId);

  return (
    <div className="carrera">
      <canvas ref={canvasRef} className="lienzo" />

      {snapshot && snapshot.screenSplatter > 0 && (
        <div
          className="glaseado-splash"
          style={{ opacity: snapshot.screenSplatter }}
          aria-hidden="true"
        />
      )}

      {snapshot && !finish && (
        <Hud snapshot={snapshot} minimapPath={minimapPath} showFps={showFps} />
      )}

      {dispositivoTactil && snapshot && !paused && !finish && !mandoTelefono && (
        <ControlesTactiles onCambio={cambiarControlTactil} />
      )}

      {/*
        Boton de pausa.

        Hasta ahora solo se podia pausar con Escape, y en un movil no hay
        tecla Escape: entrar en una carrera desde el telefono era entrar sin
        salida. Se dibuja siempre, tambien en el PC, porque un boton visible
        no estorba y adivinar un atajo si.

        `type="button"` importa: sin eso, dentro de un formulario, el navegador
        lo trata como enviar.
      */}
      {!finish && (
        <button
          type="button"
          className="boton-pausa"
          onClick={togglePause}
          aria-label={paused ? 'Reanudar la carrera' : 'Pausar la carrera'}
          title={paused ? 'Reanudar (Esc)' : 'Pausar (Esc)'}
        >
          {paused ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5l12 7-12 7z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1.2" />
              <rect x="14" y="5" width="4" height="14" rx="1.2" />
            </svg>
          )}
        </button>
      )}

      {mandoTelefono && !finish && (
        <div className="indicador-mando">📱 {mandoTelefono} al volante</div>
      )}

      {paused && !finish && (
        <div className="capa">
          <div className="panel capa-tarjeta">
            <h2 className="titulo-resultado">Pausa</h2>
            <p className="subtitulo-resultado">
              {character.name} · {track.name}
            </p>
            <div className="panel" style={{ marginBottom: '1rem' }}>
              <h3 className="panel-titulo">Controles</h3>
              <div className="ayuda-controles">
                <div>
                  <span>Acelerar</span>
                  <span>
                    <kbd>W</kbd> <kbd>↑</kbd>
                  </span>
                </div>
                <div>
                  <span>Frenar / atrás</span>
                  <span>
                    <kbd>S</kbd> <kbd>↓</kbd>
                  </span>
                </div>
                <div>
                  <span>Girar</span>
                  <span>
                    <kbd>A</kbd> <kbd>D</kbd>
                  </span>
                </div>
                <div>
                  <span>Derrapar</span>
                  <span>
                    <kbd>Espacio</kbd>
                  </span>
                </div>
                <div>
                  <span>Nitro</span>
                  <span>
                    <kbd>Shift</kbd>
                  </span>
                </div>
                <div>
                  <span>Rescate</span>
                  <span>
                    <kbd>R</kbd>
                  </span>
                </div>
                <div>
                  <span>Cámara</span>
                  <span>
                    <kbd>C</kbd>
                  </span>
                </div>
                <div>
                  <span>Pausa</span>
                  <span>
                    <kbd>Esc</kbd>
                  </span>
                </div>
              </div>
            </div>
            <div className="barra-acciones">
              <button className="boton-texto" onClick={onExit}>
                ← Salir al menú
              </button>
              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button className="boton-texto" onClick={onRestart}>
                  Reiniciar
                </button>
                <button className="boton-grande" onClick={togglePause}>
                  Continuar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {finish && (
        <div className="capa">
          <div className="panel capa-tarjeta">
            <Results
              rows={finish.rows}
              playerId="jugador-1"
              trackName={track.name}
              nuevoRecordVuelta={finish.nuevoRecordVuelta}
              nuevoRecordCarrera={finish.nuevoRecordCarrera}
              onRestart={onRestart}
              onExit={onExit}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface ResultsProps {
  rows: RaceResultRow[];
  playerId: string;
  trackName: string;
  nuevoRecordVuelta: boolean;
  nuevoRecordCarrera: boolean;
  onRestart: () => void;
  onExit: () => void;
}

function Results({
  rows,
  playerId,
  trackName,
  nuevoRecordVuelta,
  nuevoRecordCarrera,
  onRestart,
  onExit,
}: ResultsProps): JSX.Element {
  const mine = rows.find((r) => r.racerId === playerId);
  const won = mine?.position === 1;
  const podium = (mine?.position ?? 99) <= 3;

  return (
    <>
      <h2 className={`titulo-resultado${won ? ' victoria' : ''}`}>
        {won ? '¡VICTORIA!' : podium ? '¡AL PODIO!' : 'Fin de carrera'}
      </h2>
      <p className="subtitulo-resultado">
        {trackName} · Has terminado {mine ? `${mine.position}º` : '—'} de {rows.length}
        {mine?.totalTime !== null && mine?.totalTime !== undefined
          ? ` · ${formatTime(mine.totalTime)}`
          : ''}
      </p>

      {(nuevoRecordVuelta || nuevoRecordCarrera) && (
        <p style={{ textAlign: 'center', color: 'var(--oro)', fontWeight: 700 }}>
          {nuevoRecordCarrera && '🏆 Nuevo récord de carrera  '}
          {nuevoRecordVuelta && '⚡ Nueva vuelta rápida'}
        </p>
      )}

      <table className="resultados-tabla">
        <thead>
          <tr>
            <th>Pos</th>
            <th>Piloto</th>
            <th>Tiempo</th>
            <th>Mejor vuelta</th>
            <th>Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const character = getCharacter(row.characterId);
            return (
              <tr key={row.racerId} className={row.racerId === playerId ? 'yo' : undefined}>
                <td>{row.position}</td>
                <td>
                  {row.name}
                  <span style={{ opacity: 0.55, fontSize: '0.78rem' }}>
                    {' '}
                    · {character.name}
                    {row.kind === 'bot' ? ' (IA)' : ''}
                  </span>
                </td>
                <td>{formatTime(row.totalTime)}</td>
                <td>{formatTime(row.bestLapTime)}</td>
                <td>{row.championshipPoints}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {mine && mine.lapTimes.length > 0 && (
        <div className="panel" style={{ marginTop: '1rem' }}>
          <h3 className="panel-titulo">Tus vueltas</h3>
          <div className="ayuda-controles">
            {mine.lapTimes.map((t, i) => (
              <div key={i}>
                <span>Vuelta {i + 1}</span>
                <span style={{ color: t === mine.bestLapTime ? 'var(--oro)' : undefined }}>
                  {formatTime(t)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="barra-acciones" style={{ marginTop: '1.2rem' }}>
        <button className="boton-texto" onClick={onExit}>
          ← Menú principal
        </button>
        <button className="boton-grande" onClick={onRestart}>
          Repetir carrera
        </button>
      </div>
    </>
  );
}
