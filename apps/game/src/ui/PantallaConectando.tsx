/**
 * Pantalla de espera mientras despierta el servidor de carreras.
 *
 * El plan gratuito de Render duerme el proceso tras quince minutos y tarda
 * cerca de un minuto en volver. Esa espera existe y no se puede acortar sin
 * pagar, así que lo único que queda es contarla bien: decir qué pasa, que se
 * note que algo se mueve y no dejar al jugador mirando un botón muerto.
 *
 * Tres decisiones:
 *
 * 1. **No hay porcentaje.** Nadie sabe cuánto tarda en arrancar el servicio,
 *    así que una barra que avanza sería inventada, y una barra inventada que
 *    se para en el 90 % es peor que no tener ninguna. Se usa un kart que da
 *    vueltas: dice «sigo vivo» sin prometer un número.
 *
 * 2. **El mensaje cambia a los 30 segundos.** Antes de eso la espera parece
 *    normal y no hay nada que explicar. Pasados 30, lo honesto es decir que
 *    el servidor estaba dormido, porque si no el jugador piensa que se ha
 *    colgado.
 *
 * 3. **Se puede salir siempre.** Detrás hay un juego entero que no necesita
 *    este servidor: carreras contra la IA, campeonato, contrarreloj, perfil
 *    y amigos. Encerrar a alguien en una pantalla de carga mientras el resto
 *    funciona sería el peor final posible.
 */

import { useEffect, useState } from 'react';
import {
  asegurarServidor,
  estadoConexion,
  reintentarConexion,
  suscribirConexion,
  type EstadoConexion,
} from '../net/despertarServidor.js';

export function PantallaConectando({
  titulo,
  onCancelar,
}: {
  /** Qué se está intentando abrir, para que la espera tenga contexto. */
  titulo: string;
  onCancelar: () => void;
}): JSX.Element {
  const [estado, setEstado] = useState<EstadoConexion>({
    fase: 'conectando',
    segundos: 0,
    intentos: 0,
  });

  useEffect(() => suscribirConexion(setEstado), []);

  const fallo = estado.fase === 'fallo';
  const tardando = estado.fase === 'tardando';

  return (
    <div className="conectando" role="status" aria-live="polite">
      <div className="fondo-animado" />

      <div className="conectando-caja">
        <span className="conectando-rotulo">{titulo}</span>

        {!fallo && (
          <>
            {/* La pista y el kart: el movimiento es el indicador. */}
            <div className="conectando-pista" aria-hidden="true">
              <span className="conectando-kart">🏎️</span>
              <span className="conectando-dulce conectando-dulce--1">🍬</span>
              <span className="conectando-dulce conectando-dulce--2">🍭</span>
              <span className="conectando-dulce conectando-dulce--3">🧁</span>
            </div>

            <h2>{tardando ? '¡Estamos preparando la pista!' : 'Conectando con el servidor…'}</h2>

            <p>
              {tardando
                ? 'El servidor estaba dormido y está arrancando. Suele tardar un minuto la primera vez del día. En cuanto despierte, entras.'
                : 'Un momento, que esto va enseguida.'}
            </p>

            {estado.segundos > 5 && (
              <span className="conectando-tiempo">{estado.segundos}s</span>
            )}
          </>
        )}

        {fallo && (
          <>
            <span className="conectando-triste" aria-hidden="true">
              🍬
            </span>
            <h2>No hemos podido despertar el servidor</h2>
            <p>
              Puede estar tardando más de lo normal o puede ser tu conexión. Mientras tanto, el
              resto del juego funciona: carreras contra la IA, campeonato, contrarreloj y tu
              perfil no necesitan servidor.
            </p>
            <button className="boton-grande" onClick={() => void reintentarConexion()}>
              Reintentar
            </button>
          </>
        )}

        {/* Decía «Volver al menú» y lleva a la pantalla anterior, no al menú
            principal. Se llama como lo que hace. */}
        <button className="boton-texto conectando-salir" onClick={onCancelar}>
          Volver
        </button>
      </div>
    </div>
  );
}

/**
 * Aviso de reconexión encima de la carrera.
 *
 * Se cayó la conexión a media partida. No se saca al jugador de golpe: el
 * kart sigue en pantalla y esto se pone encima, porque la mayoría de los
 * cortes duran un segundo y sacarle de la carrera sería peor que el corte.
 */
export function AvisoReconectando({ perdida }: { perdida: boolean }): JSX.Element | null {
  if (!perdida) return null;
  return (
    <div className="reconectando" role="status" aria-live="polite">
      <span className="reconectando-punto" aria-hidden="true" />
      Reconectando con el servidor…
    </div>
  );
}

/**
 * Envoltorio para lo que sí necesita el servidor de carreras.
 *
 * Despierta el servicio y no deja pasar hasta que contesta. Se pone solo
 * alrededor de multijugador, volante del móvil y modo fiesta: el resto del
 * juego no toca Render y no tiene por qué esperar a nadie.
 */
export function ConServidor({
  titulo,
  onCancelar,
  children,
}: {
  titulo: string;
  onCancelar: () => void;
  children: JSX.Element;
}): JSX.Element {
  const [listo, setListo] = useState(() => estadoConexion().fase === 'listo');

  useEffect(() => {
    let vivo = true;
    // Si otra pantalla ya lo despertó hace poco, esto vuelve enseguida y no
    // se pregunta otra vez.
    void asegurarServidor().then((ok) => {
      if (vivo && ok) setListo(true);
    });
    return suscribirConexion((e) => {
      if (vivo && e.fase === 'listo') setListo(true);
    });
  }, []);

  if (!listo) return <PantallaConectando titulo={titulo} onCancelar={onCancelar} />;
  return children;
}
