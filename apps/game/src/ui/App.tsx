/**
 * Raíz de la aplicación: decide qué pantalla se ve.
 *
 * Es una máquina de estados deliberadamente simple. El estado de la carrera NO
 * vive aquí (vive en el motor); aquí solo está «en qué pantalla estoy» y los
 * ajustes del jugador.
 */

import { useCallback, useEffect, useState } from 'react';
import { TRACKS, championshipPointsFor, type CharacterId, type RaceResultRow, type TrackId } from '@candy-car/shared';
import { MainMenu, type MenuAction } from './MainMenu.js';
import { PerfilScreen, SettingsScreen } from './Menu.js';
import { Personajes } from './Personajes.js';
import { SubmenuJugar, SubmenuMultijugador } from './Submenus.js';
import { SetupScreen } from './SetupScreen.js';
import { RaceScreen } from './RaceScreen.js';
import { ConnectPhone } from './ConnectPhone.js';
import { Online } from './Online.js';
import { Introduccion } from './Introduccion.js';
import { salaCliente } from '../net/salaCliente.js';
import { CarreraOnline } from '../net/carreraOnline.js';
import { loadSettings, saveSettings, type Settings } from '../util.js';
import { loadLapGhost, loadProgression, saveProgression } from '../util.js';

const YOUTUBE_MUSIC_VIDEO_ID = 'k8nxe6UE1gY';

interface CampeonatoState {
  round: number;
  tracks: TrackId[];
  points: Record<string, number>;
}

type Screen =
  | 'menu'
  | 'modos'
  | 'multijugador'
  | 'config-carrera'
  | 'config-libre'
  | 'config-contrarreloj'
  | 'config-entrenamiento'
  | 'config-campeonato'
  | 'carrera'
  | 'libre'
  | 'contrarreloj'
  | 'entrenamiento'
  | 'campeonato'
  | 'personajes'
  | 'perfil'
  | 'ajustes'
  | 'telefono'
  | 'online'
  | 'carrera-online';

export function App(): JSX.Element {
  const [screen, setScreen] = useState<Screen>('menu');
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  /** Cambiar esta clave fuerza a React a montar una carrera nueva de cero. */
  const [raceKey, setRaceKey] = useState(0);
  /** Carrera online en curso, creada cuando el servidor da la salida. */
  const [online, setOnline] = useState<CarreraOnline | null>(null);
  const [campeonato, setCampeonato] = useState<CampeonatoState | null>(null);
  const [mostrarIntroduccion, setMostrarIntroduccion] = useState(() => {
    try { return localStorage.getItem('candycar.introduccion.v1') !== 'vista'; }
    catch { return true; }
  });

  const cerrarIntroduccion = useCallback(() => {
    setMostrarIntroduccion(false);
    try { localStorage.setItem('candycar.introduccion.v1', 'vista'); } catch { /* El juego sigue disponible sin almacenamiento. */ }
  }, []);

  // El servidor es quien decide cuándo empieza: en cuanto lo dice, montamos
  // la carrera y saltamos a ella desde donde estemos.
  useEffect(() => {
    return salaCliente.onArranque((arranque) => {
      const miId = salaCliente.snapshot.miId;
      if (!miId) return;
      setOnline(new CarreraOnline(arranque, miId));
      setRaceKey((k) => k + 1);
      setScreen('carrera-online');
    });
  }, []);

  const patchSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  // El reproductor permanece montado al cambiar de menú a carrera para que
  // la música pueda empezar desde que se abre el juego, con controles visibles.
  useEffect(() => {
    if (!settings.youtubeMusic || typeof document === 'undefined') return;
    const dock = document.createElement('aside');
    dock.className = 'youtube-musica-global';
    dock.setAttribute('aria-label', 'Música de YouTube');
    const title = document.createElement('div');
    title.className = 'youtube-musica-titulo';
    const label = document.createElement('span');
    label.textContent = 'Candy · Plan B';
    const link = document.createElement('a');
    link.href = `https://www.youtube.com/watch?v=${YOUTUBE_MUSIC_VIDEO_ID}`;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = 'YouTube ↗';
    title.append(label, link);
    const player = document.createElement('iframe');
    player.title = 'Reproductor de Candy de Plan B en YouTube';
    player.src = `https://www.youtube-nocookie.com/embed/${YOUTUBE_MUSIC_VIDEO_ID}?autoplay=1&controls=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    player.allow = 'autoplay; encrypted-media; picture-in-picture';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    const help = document.createElement('small');
    help.textContent = 'Si el navegador bloquea el inicio, pulsa ▶.';
    dock.append(title, player, help);
    document.body.append(dock);
    return () => dock.remove();
  }, [settings.youtubeMusic]);

  useEffect(() => {
    const player = document.querySelector<HTMLIFrameElement>('.youtube-musica-global iframe');
    if (!player) return;
    const applyVolume = (): void => {
      player.contentWindow?.postMessage(JSON.stringify({
        event: 'command',
        func: 'setVolume',
        args: [Math.round(settings.musicVolume * 100)],
      }), 'https://www.youtube-nocookie.com');
    };
    player.addEventListener('load', applyVolume);
    applyVolume();
    return () => player.removeEventListener('load', applyVolume);
  }, [settings.musicVolume, settings.youtubeMusic]);

  const handleMenu = useCallback((action: MenuAction) => {
    switch (action) {
      case 'jugar':
        // El botón grande lleva directo a configurar una carrera rápida:
        // es el camino más corto entre abrir el juego y estar corriendo.
        setScreen('config-carrera');
        break;
      case 'modos':
        setScreen('modos');
        break;
      case 'multijugador':
        setScreen('multijugador');
        break;
      case 'personajes':
        setScreen('personajes');
        break;
      case 'perfil':
        setScreen('perfil');
        break;
      case 'ajustes':
        setScreen('ajustes');
        break;
      case 'campeonato':
        setScreen('config-campeonato');
        break;
      // Tienda, campeonato, garage y recompensas aún no existen: sus botones
      // están deshabilitados en el menú, así que nunca llegan hasta aquí.
      default:
        break;
    }
  }, []);

  const startRace = useCallback((free: boolean) => {
    setRaceKey((k) => k + 1);
    setScreen(free ? 'libre' : 'carrera');
  }, []);

  const backToMenu = useCallback(() => setScreen('menu'), []);

  switch (screen) {
    case 'modos':
      return (
        <SubmenuJugar
          onBack={backToMenu}
          onCarreraRapida={() => setScreen('config-carrera')}
          onConduccionLibre={() => setScreen('config-libre')}
          onContrarreloj={() => setScreen('config-contrarreloj')}
          onEntrenamiento={() => setScreen('config-entrenamiento')}
          onCampeonato={() => setScreen('config-campeonato')}
        />
      );

    case 'multijugador':
      return (
        <SubmenuMultijugador
          onBack={backToMenu}
          onConectarTelefono={() => setScreen('telefono')}
          onOnline={() => setScreen('online')}
        />
      );

    case 'personajes':
      return <Personajes settings={settings} onChange={patchSettings} onBack={backToMenu} />;

    case 'perfil':
      return <PerfilScreen settings={settings} onChange={patchSettings} onBack={backToMenu} />;

    case 'ajustes':
      return <SettingsScreen settings={settings} onChange={patchSettings} onBack={backToMenu} />;

    case 'telefono':
      return (
        <ConnectPhone
          onBack={() => setScreen('multijugador')}
          slots={[{ slotId: 'jugador-1', label: 'Jugador 1' }]}
        />
      );

    case 'online':
      return (
        <Online
          settings={settings}
          onChange={patchSettings}
          onBack={() => setScreen('multijugador')}
        />
      );

    case 'carrera-online': {
      if (!online) {
        setScreen('online');
        return <div className="pantalla" />;
      }
      const yo = online.local;
      return (
        <RaceScreen
          key={raceKey}
          showFps
          youtubeMusic={settings.youtubeMusic}
          online={online}
          options={{
            trackId: online.trackId,
            quality: settings.quality,
            sfxVolume: settings.sfxVolume,
            laps: online.laps,
            playerName: settings.playerName || 'Jugador',
            playerCharacter: (yo?.characterId ?? settings.character) as CharacterId,
            playerKartColor: yo?.kartColor ?? settings.kartColor,
            botCount: 0,
            difficulty: settings.difficulty,
          }}
          onExit={() => {
            setOnline(null);
            salaCliente.revancha();
            setScreen('online');
          }}
          onRestart={() => {
            setOnline(null);
            salaCliente.revancha();
            setScreen('online');
          }}
        />
      );
    }

    case 'config-carrera':
      return (
        <SetupScreen
          title="Carrera rápida"
          settings={settings}
          onChange={patchSettings}
          onStart={() => startRace(false)}
          onBack={backToMenu}
        />
      );

    case 'config-libre':
      return (
        <SetupScreen
          title="Conducción libre"
          settings={settings}
          onChange={patchSettings}
          onStart={() => startRace(true)}
          onBack={backToMenu}
          simple
          startLabel="CONDUCIR"
        />
      );

    case 'config-contrarreloj':
      return (
        <SetupScreen
          title="Contrarreloj"
          settings={{ ...settings, laps: 1, bots: 0 }}
          onChange={(patch) => patchSettings({ ...patch, laps: 1, bots: 0 })}
          onStart={() => { setRaceKey((k) => k + 1); setScreen('contrarreloj'); }}
          onBack={() => setScreen('modos')}
          simple
          mode="contrarreloj"
          startLabel="INICIAR CONTRARRELOJ"
        />
      );

    case 'config-entrenamiento':
      return (
        <SetupScreen
          title="Entrenamiento"
          settings={{ ...settings, laps: 99, bots: 0 }}
          onChange={(patch) => patchSettings({ ...patch, laps: 99, bots: 0 })}
          onStart={() => { setRaceKey((k) => k + 1); setScreen('entrenamiento'); }}
          onBack={() => setScreen('modos')}
          simple
          mode="entrenamiento"
          startLabel="EMPEZAR A PRACTICAR"
        />
      );

    case 'config-campeonato':
      return (
        <SetupScreen
          title="Campeonato"
          settings={settings}
          onChange={patchSettings}
          onStart={() => {
            const start = Math.max(0, TRACKS.findIndex((track) => track.id === settings.trackId));
            const tracks = [...TRACKS.slice(start), ...TRACKS.slice(0, start)].map((track) => track.id as TrackId);
            setCampeonato({ round: 0, tracks, points: {} });
            setRaceKey((k) => k + 1);
            setScreen('campeonato');
          }}
          onBack={() => setScreen('modos')}
          startLabel="EMPEZAR CAMPEONATO"
        />
      );

    case 'carrera':
    case 'libre':
    case 'contrarreloj':
    case 'entrenamiento':
    case 'campeonato': {
      const free = screen === 'libre';
      const training = screen === 'entrenamiento';
      const timeTrial = screen === 'contrarreloj';
      const enCampeonato = screen === 'campeonato';
      const serie = enCampeonato ? campeonato : null;
      const pista = serie ? serie.tracks[serie.round]! : settings.trackId;
      if (enCampeonato && !serie) {
        setScreen('config-campeonato');
        return <div className="pantalla" />;
      }
      return (
        <RaceScreen
          key={raceKey}
          freeRoam={free || training}
          training={training}
          timeTrial={timeTrial}
          championship={serie ? { round: serie.round, total: serie.tracks.length, points: serie.points } : undefined}
          onRaceComplete={enCampeonato ? (rows: RaceResultRow[]) => {
            setCampeonato((prev) => {
              if (!prev) return prev;
              const points = { ...prev.points };
              for (const row of rows) points[row.name] = (points[row.name] ?? 0) + championshipPointsFor(row.position);
              return { ...prev, points };
            });
          } : undefined}
          showFps
          youtubeMusic={settings.youtubeMusic}
          options={{
            trackId: pista,
            quality: settings.quality,
            sfxVolume: settings.sfxVolume,
            laps: free || training ? 99 : timeTrial ? 1 : settings.laps,
            playerName: settings.playerName || 'Jugador',
            playerCharacter: settings.character as CharacterId,
            playerKartColor: settings.kartColor,
            botCount: free || training || timeTrial ? 0 : settings.bots,
            difficulty: settings.difficulty,
            skipCountdown: free || training,
            ghost: timeTrial ? loadLapGhost(settings.trackId) : null,
          }}
          onExit={backToMenu}
          onRestart={() => {
            if (enCampeonato && serie) {
              if (serie.round + 1 < serie.tracks.length) {
                setCampeonato((prev) => prev ? { ...prev, round: prev.round + 1 } : prev);
                setRaceKey((k) => k + 1);
              } else {
                const yo = settings.playerName || 'Jugador';
                const ganador = Object.entries(serie.points).sort((a, b) => b[1] - a[1])[0]?.[0];
                if (ganador === yo) {
                  const progreso = loadProgression();
                  saveProgression({ ...progreso, trophies: progreso.trophies + 1 });
                }
                setCampeonato(null);
                setScreen('menu');
              }
            } else if (training || timeTrial) {
              setRaceKey((k) => k + 1);
              setScreen(training ? 'entrenamiento' : 'contrarreloj');
            } else startRace(free);
          }}
        />
      );
    }

    default:
      return (
        <>
          <MainMenu settings={settings} onAction={handleMenu} />
          {mostrarIntroduccion && (
            <Introduccion
              onJugarEnCelular={() => { cerrarIntroduccion(); setScreen('config-carrera'); }}
              onUsarTelefonoComoVolante={() => { cerrarIntroduccion(); setScreen('telefono'); }}
              onCerrar={cerrarIntroduccion}
            />
          )}
        </>
      );
  }
}
