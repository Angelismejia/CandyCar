/**
 * Multijugador online: buscar sala, crearla y el lobby de espera.
 *
 * Todo lo que se ve aquí viene del servidor: los huecos, quién está listo,
 * las reglas. El cliente no decide nada, solo pide cosas. Así dos jugadores
 * nunca pueden estar viendo lobbies distintos.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  CHARACTERS,
  DIFFICULTY_LABELS,
  TRACKS,
  getCharacter,
  type Difficulty,
  type RoomSummary,
  type TrackId,
} from '@candy-car/shared';
import { CabeceraPantalla } from './Submenus.js';
import { retratoDe } from './retratos.js';
import { salaCliente, type EstadoSala } from '../net/salaCliente.js';
import type { Settings } from '../util.js';

export interface OnlineProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onBack: () => void;
}

export function Online({ settings, onChange, onBack }: OnlineProps): JSX.Element {
  const [estado, setEstado] = useState<EstadoSala>(salaCliente.snapshot);
  const [codigo, setCodigo] = useState('');
  const [listado, setListado] = useState<RoomSummary[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    salaCliente.conectar();
    return salaCliente.subscribe(setEstado);
  }, []);

  const refrescar = async (): Promise<void> => {
    setBuscando(true);
    setListado(await salaCliente.listar());
    setBuscando(false);
  };

  useEffect(() => {
    void refrescar();
    const id = window.setInterval(() => void refrescar(), 6000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const datosJugador = {
    name: settings.playerName || 'Jugador',
    characterId: settings.character,
    kartColor: settings.kartColor,
  };

  const crear = async (): Promise<void> => {
    setAviso(null);
    const r = await salaCliente.crear({
      ...datosJugador,
      settings: {
        trackId: settings.trackId,
        laps: settings.laps,
        difficulty: settings.difficulty,
      },
    });
    if (!r.ok) setAviso(r.error ?? 'No se pudo crear la sala.');
  };

  const unirse = async (code: string): Promise<void> => {
    setAviso(null);
    const limpio = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (limpio.length < 4) {
      setAviso('El código de sala son 5 letras.');
      return;
    }
    const r = await salaCliente.unirse({ ...datosJugador, code: limpio });
    if (!r.ok) setAviso(r.error ?? 'No se pudo entrar.');
  };

  // Dentro de una sala -> lobby.
  if (estado.sala) {
    return <Lobby estado={estado} settings={settings} onChange={onChange} />;
  }

  return (
    <div className="pantalla">
      <div className="fondo-animado" />
      <div className="config">
        <CabeceraPantalla
          titulo="Multijugador online"
          subtitulo="Crea una sala o únete con un código"
          onBack={onBack}
        />

        {!estado.conectado && (
          <div className="panel" style={{ borderColor: '#f0a3a3' }}>
            <h3 className="panel-titulo" style={{ color: '#c62a4f' }}>
              Sin conexión con el servidor
            </h3>
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              {estado.error ??
                'Conectando… Si no arranca, abre otra terminal y ejecuta npm run dev:server'}
            </p>
          </div>
        )}

        {aviso && (
          <div className="panel" style={{ borderColor: '#f0a3a3' }}>
            <p style={{ margin: 0, fontWeight: 800, color: '#c62a4f' }}>{aviso}</p>
          </div>
        )}

        <div className="config-fila">
          <div className="panel">
            <h3 className="panel-titulo">Entrar con código</h3>
            <p style={{ marginTop: 0, fontSize: '0.86rem', color: 'var(--texto-suave)', fontWeight: 700 }}>
              Pide el código de 5 letras a quien haya creado la sala.
            </p>
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase().slice(0, 5))}
              placeholder="ABCDE"
              style={{
                fontSize: '2rem',
                letterSpacing: '0.35em',
                textAlign: 'center',
                width: '100%',
                fontWeight: 800,
              }}
              aria-label="Código de sala"
            />
            <div className="barra-acciones" style={{ marginTop: '0.8rem' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--texto-suave)', fontWeight: 700 }}>
                {estado.pingMs !== null ? `Latencia ${estado.pingMs} ms` : 'Midiendo latencia…'}
              </span>
              <button className="boton-grande" onClick={() => void unirse(codigo)}>
                Entrar
              </button>
            </div>
          </div>

          <div className="panel">
            <h3 className="panel-titulo">Crear una sala</h3>
            <p style={{ marginTop: 0, fontSize: '0.86rem', color: 'var(--texto-suave)', fontWeight: 700 }}>
              Serás el anfitrión: eliges pista, vueltas y cuándo se arranca.
              Los huecos libres los rellenan bots.
            </p>
            <p style={{ fontSize: '0.84rem', fontWeight: 800 }}>
              {TRACKS.find((t) => t.id === settings.trackId)?.name} · {settings.laps} vueltas ·{' '}
              {DIFFICULTY_LABELS[settings.difficulty]}
            </p>
            <button className="boton-grande" onClick={() => void crear()}>
              Crear sala
            </button>
          </div>
        </div>

        <div className="panel">
          <h3 className="panel-titulo">
            Salas públicas {buscando && <span style={{ opacity: 0.6 }}>· buscando…</span>}
          </h3>
          {listado.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--texto-suave)', fontWeight: 700 }}>
              No hay ninguna sala pública abierta ahora mismo. Crea una tú.
            </p>
          ) : (
            <table className="resultados-tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Anfitrión</th>
                  <th>Mundo</th>
                  <th>Jugadores</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {listado.map((s) => (
                  <tr key={s.code}>
                    <td style={{ fontWeight: 900, letterSpacing: '0.1em' }}>{s.code}</td>
                    <td>{s.anfitrion}</td>
                    <td>{TRACKS.find((t) => t.id === s.trackId)?.name ?? s.trackId}</td>
                    <td>
                      {s.jugadores}/{s.maxCorredores}
                    </td>
                    <td>
                      <button className="chip" onClick={() => void unirse(s.code)}>
                        Entrar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Lobby({
  estado,
  settings,
  onChange,
}: {
  estado: EstadoSala;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}): JSX.Element {
  const sala = estado.sala!;
  const soyAnfitrion = sala.anfitrionId === estado.miId;
  const yo = sala.slots.find((s) => s.racerId === estado.miId);
  const [avisoInicio, setAvisoInicio] = useState<string | null>(null);

  const enlace = useMemo(
    () => `${location.origin}${location.pathname}?sala=${sala.code}`,
    [sala.code],
  );

  const copiar = (): void => {
    void navigator.clipboard?.writeText(enlace).catch(() => undefined);
  };

  const empezar = async (): Promise<void> => {
    const r = await salaCliente.empezar();
    if (!r.ok) setAvisoInicio(r.error ?? 'No se puede empezar todavía.');
    else setAvisoInicio(null);
  };

  return (
    <div className="pantalla">
      <div className="fondo-animado" />
      <div className="config">
        <CabeceraPantalla
          titulo={`Sala ${sala.code}`}
          subtitulo={`${sala.slots.filter((s) => s.kind === 'humano').length} jugadores · ${
            sala.slots.length
          } en parrilla`}
          onBack={() => salaCliente.salir()}
        />

        <div className="config-fila">
          {/* --- Parrilla --- */}
          <div className="panel">
            <h3 className="panel-titulo">Parrilla de salida</h3>
            <div className="rejilla-slots">
              {sala.slots.map((s) => {
                const personaje = getCharacter(s.characterId);
                const color = personaje.kartColors[s.kartColor % personaje.kartColors.length]!;
                return (
                  <div
                    key={s.racerId}
                    className={`slot${s.racerId === estado.miId ? ' yo' : ''}${
                      s.desconectado ? ' caido' : ''
                    }`}
                    style={{ ['--color-piloto' as string]: color }}
                  >
                    <span className="slot-num">{s.index + 1}</span>
                    <img src={retratoDe(s.characterId).webp} alt="" />
                    <div className="slot-datos">
                      <b>{s.name}</b>
                      <small>
                        {personaje.name}
                        {s.kind === 'bot' && ' · IA'}
                        {s.anfitrion && ' · anfitrión'}
                        {s.desconectado && ' · desconectado'}
                      </small>
                    </div>
                    <span className={`slot-estado${s.listo ? ' ok' : ''}`}>
                      {s.kind === 'bot' ? 'IA' : s.listo ? 'Listo' : 'Esperando'}
                    </span>
                    {s.pingMs !== null && <span className="slot-ping">{s.pingMs} ms</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* --- Tu piloto y las reglas --- */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="panel">
              <h3 className="panel-titulo">Tu piloto</h3>
              <div className="opciones">
                {CHARACTERS.map((c) => (
                  <button
                    key={c.id}
                    className={`chip${settings.character === c.id ? ' activo' : ''}`}
                    onClick={() => {
                      onChange({ character: c.id, kartColor: 0 });
                      salaCliente.elegir({ characterId: c.id, kartColor: 0 });
                    }}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <div className="opciones" style={{ marginTop: '0.5rem' }}>
                {getCharacter(settings.character).kartColors.map((color, i) => (
                  <button
                    key={color}
                    className={`chip chip-color${settings.kartColor === i ? ' activo' : ''}`}
                    style={{ background: color }}
                    onClick={() => {
                      onChange({ kartColor: i });
                      salaCliente.elegir({ kartColor: i });
                    }}
                    aria-label={`Color ${i + 1}`}
                  />
                ))}
              </div>
            </div>

            <div className="panel">
              <h3 className="panel-titulo">
                Reglas {!soyAnfitrion && <span style={{ opacity: 0.6 }}>· las pone el anfitrión</span>}
              </h3>

              <div className="hud-etiqueta">Mundo</div>
              <div className="opciones" style={{ marginTop: '0.3rem' }}>
                {TRACKS.map((t) => (
                  <button
                    key={t.id}
                    className={`chip${sala.settings.trackId === t.id ? ' activo' : ''}`}
                    disabled={!soyAnfitrion}
                    onClick={() => salaCliente.cambiarAjustes({ trackId: t.id as TrackId })}
                  >
                    {t.name}
                  </button>
                ))}
              </div>

              <div className="hud-etiqueta" style={{ marginTop: '0.6rem' }}>
                Vueltas
              </div>
              <div className="opciones" style={{ marginTop: '0.3rem' }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    className={`chip${sala.settings.laps === n ? ' activo' : ''}`}
                    disabled={!soyAnfitrion}
                    onClick={() => salaCliente.cambiarAjustes({ laps: n })}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="hud-etiqueta" style={{ marginTop: '0.6rem' }}>
                Dificultad de la IA
              </div>
              <div className="opciones" style={{ marginTop: '0.3rem' }}>
                {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    className={`chip${sala.settings.difficulty === d ? ' activo' : ''}`}
                    disabled={!soyAnfitrion}
                    onClick={() => salaCliente.cambiarAjustes({ difficulty: d })}
                  >
                    {DIFFICULTY_LABELS[d]}
                  </button>
                ))}
              </div>

              <label
                style={{
                  display: 'flex',
                  gap: '0.5rem',
                  alignItems: 'center',
                  marginTop: '0.8rem',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  opacity: soyAnfitrion ? 1 : 0.6,
                }}
              >
                <input
                  type="checkbox"
                  checked={sala.settings.rellenarConBots}
                  disabled={!soyAnfitrion}
                  onChange={(e) =>
                    salaCliente.cambiarAjustes({ rellenarConBots: e.target.checked })
                  }
                />
                Rellenar la parrilla con bots
              </label>

              <label
                style={{
                  display: 'flex',
                  gap: '0.5rem',
                  alignItems: 'center',
                  marginTop: '0.4rem',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  opacity: soyAnfitrion ? 1 : 0.6,
                }}
              >
                <input
                  type="checkbox"
                  checked={sala.settings.privada}
                  disabled={!soyAnfitrion}
                  onChange={(e) => salaCliente.cambiarAjustes({ privada: e.target.checked })}
                />
                Sala privada (no aparece en el listado)
              </label>
            </div>
          </div>
        </div>

        <div className="panel">
          <h3 className="panel-titulo">Invitar</h3>
          <p style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', fontWeight: 700 }}>
            Código: <strong style={{ letterSpacing: '0.2em' }}>{sala.code}</strong>
          </p>
          <div className="opciones">
            <button className="chip" onClick={copiar}>
              Copiar enlace de invitación
            </button>
          </div>
        </div>

        {avisoInicio && (
          <p style={{ color: '#c62a4f', fontWeight: 800, textAlign: 'center' }}>{avisoInicio}</p>
        )}

        <div className="barra-acciones">
          <button
            className={`chip${yo?.listo ? ' activo' : ''}`}
            onClick={() => salaCliente.marcarListo(!yo?.listo)}
          >
            {yo?.listo ? '✓ Estoy listo' : 'Marcarme listo'}
          </button>

          {soyAnfitrion ? (
            <button className="boton-grande" onClick={() => void empezar()}>
              ¡A CORRER!
            </button>
          ) : (
            <span style={{ fontSize: '0.86rem', color: 'var(--texto-suave)', fontWeight: 700 }}>
              Esperando a que el anfitrión dé la salida…
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
