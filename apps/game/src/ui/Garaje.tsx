/**
 * El garaje: donde se gastan las monedas.
 *
 * Las monedas se recogían en carrera desde el primer día y no servían para
 * nada. El menú principal hasta les quitó el contador, con un comentario
 * que decía que volvería «el día que haya donde gastarlas». Es hoy.
 *
 * Se compran los colores de kart que cada piloto ya trae en su ficha. La
 * pantalla se organiza por piloto y no por color, porque un color solo no
 * significa nada: lo que el jugador quiere ver es cómo queda SU kart.
 */

import { useState } from 'react';
import { CHARACTERS, type CharacterId } from '@candy-car/shared';
import { CabeceraPantalla } from './Submenus.js';
import { retratoDe } from './retratos.js';
import {
  colorDesbloqueado,
  comprarColor,
  loadProgression,
  precioColor,
  type Progression,
  type Settings,
} from '../util.js';

export interface GarajeProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onBack: () => void;
}

/** Lo que se le dice al jugador cuando una compra no sale. */
const MOTIVOS = {
  'sin-monedas': 'Te faltan monedas. Corre una carrera y vuelve.',
  'ya-lo-tienes': 'Ese ya lo tienes.',
} as const;

export function Garaje({ settings, onChange, onBack }: GarajeProps): JSX.Element {
  const [progresion, setProgresion] = useState<Progression>(() => loadProgression());
  /** Último mensaje, para contar qué ha pasado sin abrir un diálogo. */
  const [aviso, setAviso] = useState<string | null>(null);

  const comprar = (personaje: CharacterId, indice: number): void => {
    const r = comprarColor(personaje, indice);
    if (!r.ok) {
      setAviso(MOTIVOS[r.motivo]);
      return;
    }
    setProgresion(r.progression);
    // Se equipa al comprarlo. Comprar un color y tener que ir a buscarlo
    // a otra pantalla para ponértelo sería hacer el trabajo dos veces.
    onChange({ character: personaje, kartColor: indice });
    setAviso(null);
  };

  return (
    <div className="pantalla">
      <div className="fondo-animado" />
      <div className="config config-garaje">
        <CabeceraPantalla
          titulo="Garaje"
          subtitulo="Gasta las monedas que recoges en carrera"
          onBack={onBack}
        />

        <div className="panel garaje-cartera">
          <span className="hud-etiqueta">Tu cartera</span>
          <strong className="garaje-monedas">
            {progresion.coins.toLocaleString('es-ES')} <small>monedas</small>
          </strong>
          {aviso && (
            <p className="garaje-aviso" role="status">
              {aviso}
            </p>
          )}
        </div>

        <div className="garaje-rejilla">
          {CHARACTERS.map((personaje) => {
            const retrato = retratoDe(personaje.id);
            const esActual = settings.character === personaje.id;
            return (
              <section className="panel garaje-piloto" key={personaje.id}>
                <div className="garaje-piloto-cabecera">
                  <img src={retrato.webp} alt="" className="garaje-retrato" />
                  <div>
                    <strong>{personaje.name}</strong>
                    <small>{personaje.specialty}</small>
                  </div>
                </div>

                <div className="garaje-colores">
                  {personaje.kartColors.map((color, i) => {
                    const tiene = colorDesbloqueado(progresion, personaje.id as CharacterId, i);
                    const precio = precioColor(i);
                    const puesto = esActual && settings.kartColor === i;
                    const alcanza = progresion.coins >= precio;
                    return (
                      <button
                        key={color}
                        type="button"
                        className={`garaje-color${tiene ? ' tiene' : ''}${puesto ? ' puesto' : ''}`}
                        onClick={() =>
                          tiene
                            ? onChange({ character: personaje.id as CharacterId, kartColor: i })
                            : comprar(personaje.id as CharacterId, i)
                        }
                        /*
                          Lo que no te puedes permitir se deja pulsable a
                          proposito: al tocarlo dice cuanto te falta, que es
                          mas util que un boton muerto que no explica nada.
                        */
                        aria-label={
                          tiene
                            ? `Poner el color ${i + 1} a ${personaje.name}`
                            : `Comprar el color ${i + 1} de ${personaje.name} por ${precio} monedas`
                        }
                        aria-pressed={puesto}
                      >
                        <span className="garaje-muestra" style={{ background: color }} />
                        <small className={tiene ? '' : alcanza ? 'garaje-precio' : 'garaje-caro'}>
                          {tiene ? (puesto ? 'Puesto' : 'Tuyo') : `${precio}`}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
