/** Configuración de carrera por pasos: piloto, mundo y reglas. */

import { useState } from 'react';
import { DIFFICULTY_LABELS, TRACKS, getCharacter, type Difficulty, type TrackId } from '@candy-car/shared';
import type { Settings } from '../util.js';
import { formatTime, loadProgression } from '../util.js';
import { CabeceraPantalla } from './Submenus.js';
import { Personajes } from './Personajes.js';
import { retratoDe } from './retratos.js';
import { pantallaCompletaSiMovil } from '../pwa/pantallaCompleta.js';

const WORLD_ART: Record<TrackId, string> = {
  'candy-kingdom': '/img/worlds/world-caramelo.webp',
  'paraiso-caribeno': '/img/worlds/world-coco.webp',
  'ciudad-neon': '/img/worlds/world-chicle.webp',
  'reino-helado': '/img/worlds/world-sundae.webp',
  'volcan-rush': '/img/worlds/world-chocolate.webp',
  'ruta-galaxia': '/img/worlds/world-galaxia.webp',
};

const WORLD_SHORT: Record<TrackId, string> = {
  'candy-kingdom': 'FRESA · 01',
  'paraiso-caribeno': 'COCO · 02',
  'ciudad-neon': 'CHICLE · 03',
  'reino-helado': 'SUNDAE · 04',
  'volcan-rush': 'CACAO · 05',
  'ruta-galaxia': 'CONFITES · 06',
};

type SetupStep = 'personaje' | 'mundo' | 'reglas';
const STEPS: { id: SetupStep; label: string }[] = [
  { id: 'personaje', label: 'Piloto' },
  { id: 'mundo', label: 'Mundo' },
  { id: 'reglas', label: 'Reglas' },
];

export interface SetupScreenProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onStart: () => void;
  onBack: () => void;
  title: string;
  /** El modo libre conserva sus ajustes simples, pero sigue el mismo flujo. */
  simple?: boolean;
  startLabel?: string;
  mode?: 'libre' | 'contrarreloj' | 'entrenamiento';
}

function IndicadorPasos({ paso }: { paso: SetupStep }): JSX.Element {
  const actual = STEPS.findIndex((step) => step.id === paso);
  return (
    <nav className="setup-pasos" aria-label="Pasos para configurar la carrera">
      {STEPS.map((step, index) => (
        <div
          key={step.id}
          className={`setup-paso${index === actual ? ' actual' : ''}${index < actual ? ' completado' : ''}`}
          aria-current={index === actual ? 'step' : undefined}
        >
          <span>{index < actual ? '✓' : `0${index + 1}`}</span>
          {step.label}
        </div>
      ))}
    </nav>
  );
}

export function SetupScreen({
  settings,
  onChange,
  onStart,
  onBack,
  title,
  simple = false,
  startLabel = '¡A CORRER!',
  mode,
}: SetupScreenProps): JSX.Element {
  const [paso, setPaso] = useState<SetupStep>('personaje');
  const personaje = getCharacter(settings.character);
  const retrato = retratoDe(personaje.id);
  const progreso = loadProgression();
  const record = progreso.records[settings.trackId];
  const mundo = TRACKS.find((track) => track.id === settings.trackId) ?? TRACKS[0]!;

  if (paso === 'personaje') {
    return (
      <Personajes
        settings={settings}
        onChange={onChange}
        onBack={onBack}
        onConfirmar={() => setPaso('mundo')}
      />
    );
  }

  const pasoAnterior = (): void => setPaso(paso === 'reglas' ? 'mundo' : 'personaje');

  return (
    <div className="pantalla">
      <div className="fondo-animado" />
      <div className="config config-asistente">
        <CabeceraPantalla
          titulo={paso === 'mundo' ? 'Elige el mundo' : simple ? 'Prepara tu paseo' : 'Elige las reglas'}
          subtitulo={`${title} · Paso ${paso === 'mundo' ? '2' : '3'} de 3`}
          onBack={pasoAnterior}
        />
        <IndicadorPasos paso={paso} />

        {paso === 'mundo' ? (
          <section className="panel setup-panel-mundo">
            <div className="setup-panel-heading">
              <div>
                <span className="hud-etiqueta">El siguiente paso</span>
                <h2 className="panel-titulo">¿Dónde corremos, {personaje.name}?</h2>
              </div>
              <img src={retrato.webp} alt="" className="setup-mini-piloto" />
            </div>
            <div className="mundos setup-mundos">
              {TRACKS.map((track) => (
                <button
                  key={track.id}
                  className={`mundo${track.id === settings.trackId ? ' activo' : ''}`}
                  onClick={() => onChange({ trackId: track.id as TrackId })}
                  aria-pressed={track.id === settings.trackId}
                >
                  <div
                    className="mundo-cielo"
                    style={{
                      backgroundImage: `linear-gradient(180deg, rgba(30, 15, 40, 0.04) 22%, rgba(30, 15, 40, 0.66) 100%), url(${WORLD_ART[track.id]})`,
                    }}
                  >
                    <span className="mundo-edicion">{WORLD_SHORT[track.id]}</span>
                    {track.id === settings.trackId && <span className="mundo-seleccionado">✓</span>}
                  </div>
                  <div className="mundo-texto">
                    <div className="mundo-nombre">{track.name}</div>
                    <div className="mundo-sub">{track.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
            <p className="setup-world-note">
              <strong>{mundo.name}</strong> · agarre {Math.round(mundo.surfaceGrip * 100)}% ·{' '}
              {mundo.checkpointCount} checkpoints
              {record?.bestLapMs
                ? ` · tu mejor vuelta: ${formatTime(record.bestLapMs)}`
                : ' · aún no tienes récord en este mundo'}
            </p>
          </section>
        ) : (
          <>
            <section className="panel setup-resumen-final">
              <span className="hud-etiqueta">Tu carrera</span>
              <div className="setup-resumen-pareja">
                <div className="setup-resumen-piloto">
                  <img src={retrato.webp} alt="" />
                  <span><small>Piloto</small><strong>{personaje.name}</strong></span>
                </div>
                <span className="setup-resumen-separador" aria-hidden="true">+</span>
                <div className="setup-resumen-mundo">
                  <img src={WORLD_ART[mundo.id]} alt="" />
                  <span><small>Mundo</small><strong>{mundo.name}</strong></span>
                </div>
              </div>
            </section>

            {mode || simple ? (
              <section className="panel setup-free-note">
                <span className="setup-free-icon" aria-hidden="true">✦</span>
                <div>
                  <h2 className="panel-titulo">{mode === 'contrarreloj' ? 'Contrarreloj' : mode === 'entrenamiento' ? 'Entrenamiento' : 'Conducción libre'}</h2>
                  <p>{mode === 'contrarreloj'
                    ? 'Una vuelta, sin rivales. Corre contra tu mejor tiempo y su fantasma.'
                    : mode === 'entrenamiento'
                      ? 'Practica aceleración, derrape y objetos sin rivales ni presión de tiempo.'
                      : 'Explora el circuito y practica a tu ritmo. Sin vueltas ni rivales.'}</p>
                </div>
              </section>
            ) : (
              <section className="panel setup-reglas">
                <div>
                  <span className="hud-etiqueta">Vueltas</span>
                  <div className="opciones" style={{ marginTop: '0.3rem' }}>
                    {[1, 2, 3, 4, 5, 7].map((laps) => (
                      <button
                        key={laps}
                        className={`chip${settings.laps === laps ? ' activo' : ''}`}
                        onClick={() => onChange({ laps })}
                        aria-pressed={settings.laps === laps}
                      >
                        {laps}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="hud-etiqueta">Rivales</span>
                  <div className="opciones" style={{ marginTop: '0.3rem' }}>
                    {[0, 1, 3, 5, 7].map((bots) => (
                      <button
                        key={bots}
                        className={`chip${settings.bots === bots ? ' activo' : ''}`}
                        onClick={() => onChange({ bots })}
                        aria-pressed={settings.bots === bots}
                      >
                        {bots === 0 ? 'Ninguno' : bots}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="hud-etiqueta">Dificultad</span>
                  <div className="opciones" style={{ marginTop: '0.3rem' }}>
                    {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((difficulty) => (
                      <button
                        key={difficulty}
                        className={`chip${settings.difficulty === difficulty ? ' activo' : ''}`}
                        onClick={() => onChange({ difficulty })}
                        aria-pressed={settings.difficulty === difficulty}
                      >
                        {DIFFICULTY_LABELS[difficulty]}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        <div className="barra-acciones setup-acciones">
          <button className="boton-texto" onClick={pasoAnterior}>← Volver</button>
          {/*
            La pantalla completa se pide en el boton de empezar, y no ya
            dentro de la carrera: tiene que ir dentro del gesto del jugador,
            y este es el ultimo que hay antes de ponerse a correr.
          */}
          {paso === 'mundo' ? (
            <button className="boton-grande" onClick={() => setPaso('reglas')}>
              Elegir reglas <span aria-hidden="true">→</span>
            </button>
          ) : (
            <button
              className="boton-grande"
              onClick={() => {
                pantallaCompletaSiMovil();
                onStart();
              }}
            >
              {startLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
