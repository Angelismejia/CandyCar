/**
 * Raíz de la aplicación: decide qué pantalla se ve.
 *
 * Es una máquina de estados deliberadamente simple. El estado de la carrera NO
 * vive aquí (vive en el motor); aquí solo está «en qué pantalla estoy» y los
 * ajustes del jugador.
 */

import { useCallback, useEffect, useState } from 'react';
import type { CharacterId } from '@candy-car/shared';
import { MainMenu, type MenuAction } from './MainMenu.js';
import { PerfilScreen, SettingsScreen } from './Menu.js';
import { Personajes } from './Personajes.js';
import { SubmenuJugar, SubmenuMultijugador } from './Submenus.js';
import { SetupScreen } from './SetupScreen.js';
import { RaceScreen } from './RaceScreen.js';
import { ConnectPhone } from './ConnectPhone.js';
import { Online } from './Online.js';
import { salaCliente } from '../net/salaCliente.js';
import { CarreraOnline } from '../net/carreraOnline.js';
import { loadSettings, saveSettings, type Settings } from '../util.js';

type Screen =
  | 'menu'
  | 'modos'
  | 'multijugador'
  | 'config-carrera'
  | 'config-libre'
  | 'carrera'
  | 'libre'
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
          online={online}
          options={{
            trackId: online.trackId,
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

    case 'carrera':
    case 'libre': {
      const free = screen === 'libre';
      return (
        <RaceScreen
          key={raceKey}
          freeRoam={free}
          showFps
          options={{
            trackId: settings.trackId,
            laps: free ? 99 : settings.laps,
            playerName: settings.playerName || 'Jugador',
            playerCharacter: settings.character as CharacterId,
            playerKartColor: settings.kartColor,
            botCount: free ? 0 : settings.bots,
            difficulty: settings.difficulty,
            skipCountdown: free,
          }}
          onExit={backToMenu}
          onRestart={() => startRace(free)}
        />
      );
    }

    default:
      return <MainMenu settings={settings} onAction={handleMenu} />;
  }
}
