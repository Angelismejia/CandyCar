/**
 * Escenario del lobby: la ilustración de la pista a pantalla completa.
 *
 * Es una imagen de verdad, no formas dibujadas con CSS. Eso importa porque el
 * fondo tiene que estar al mismo nivel de acabado que las ilustraciones de los
 * personajes; cualquier cosa hecha con círculos y degradados se nota al lado
 * de un render 3D y rompe la ilusión.
 *
 * Encima van tres capas muy finas:
 *
 *  1. Un velo crema por la izquierda, para que el logo y los botones se lean
 *     sobre la pista sin tener que oscurecer toda la imagen.
 *  2. Una viñeta cálida que hunde las esquinas.
 *  3. Caramelos flotando, que dan vida sin distraer.
 *
 * El movimiento del ratón desplaza y acerca la imagen muy poco (unos pocos
 * píxeles). Es deliberadamente sutil: un paralaje exagerado sobre una foto
 * plana delata que es plana.
 */

import { useEffect, useRef } from 'react';

interface EscenarioProps {
  /** Desactiva el paralaje y las animaciones. */
  sinMovimiento?: boolean;
}

export function Escenario({ sinMovimiento = false }: EscenarioProps): JSX.Element {
  const raiz = useRef<HTMLDivElement | null>(null);

  // El paralaje escribe variables CSS en vez de pasar por el estado de React:
  // mover el ratón dispara decenas de eventos por segundo y no debe provocar
  // ni un solo re-render.
  useEffect(() => {
    if (sinMovimiento) return;
    const el = raiz.current;
    if (!el) return;

    let pendiente = false;
    let x = 0;
    let y = 0;
    const aplicar = (): void => {
      pendiente = false;
      el.style.setProperty('--px', x.toFixed(4));
      el.style.setProperty('--py', y.toFixed(4));
    };
    const alMover = (e: PointerEvent): void => {
      x = e.clientX / window.innerWidth - 0.5;
      y = e.clientY / window.innerHeight - 0.5;
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(aplicar);
      }
    };

    window.addEventListener('pointermove', alMover, { passive: true });
    return () => window.removeEventListener('pointermove', alMover);
  }, [sinMovimiento]);

  return (
    <div className={`escenario${sinMovimiento ? ' quieto' : ''}`} ref={raiz} aria-hidden="true">
      <div className="escena-foto" />
      <div className="escena-velo" />
      <div className="escena-vineta" />
      <GlaseadoSuperior />
      <GlaseadoInferior />
      {!sinMovimiento && <Particulas />}
    </div>
  );
}

/* ------------------------------------------------ Bordes de glaseado */

/**
 * Glaseado de fresa que chorrea desde el borde de arriba, con granillos.
 *
 * Va con `pointer-events: none` en el CSS: es decoración y no debe robarle
 * ni un clic a los botones que tiene debajo.
 */
function GlaseadoSuperior(): JSX.Element {
  return (
    <svg
      className="glaseado-arriba"
      viewBox="0 0 1600 190"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gl-fresa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff8fb4" />
          <stop offset="55%" stopColor="#f5589a" />
          <stop offset="100%" stopColor="#e23a7c" />
        </linearGradient>
      </defs>

      <path
        d="M0 0h1600v74c-26 0-34 38-58 38s-30-22-54-22-28 52-54 52-30-54-56-54-26 30-50 30-30-36-56-36-30 62-58 62-30-64-58-64-26 34-52 34-32-40-58-40-30 54-58 54-30-56-58-56-26 32-52 32-32-38-58-38-30 52-58 52-30-58-58-58-26 30-52 30-32-36-58-36-30 56-58 56-30-58-58-58-26 32-52 32-32-36-58-36-28 40-54 40-30-30-56-30-28 48-54 48-30-50-56-50-26 26-50 26-30-30-56-30V0z"
        fill="url(#gl-fresa)"
      />
      {/* Brillo en el borde superior: lo que lo hace parecer glaseado y no pintura */}
      <path
        d="M0 10h1600v26c-26 0-34 16-58 16s-30-10-54-10-28 22-54 22-30-24-56-24-26 13-50 13-30-16-56-16-30 26-58 26-30-28-58-28-26 15-52 15-32-18-58-18-30 23-58 23-30-24-58-24-26 14-52 14-32-16-58-16-30 22-58 22-30-25-58-25-26 13-52 13-32-15-58-15-30 24-58 24-30-25-58-25-26 14-52 14-32-15-58-15-28 17-54 17-30-13-56-13-28 20-54 20-30-21-56-21-26 11-50 11-30-13-56-13V10z"
        fill="#ffffff"
        opacity="0.3"
      />

      {/* Granillos de colores pegados al glaseado */}
      {[
        [90, 44, -18, '#ffd166'],
        [230, 56, 24, '#4de3ff'],
        [360, 38, 60, '#b5c47d'],
        [520, 60, -40, '#fffaf3'],
        [690, 42, 12, '#ffd166'],
        [860, 58, -28, '#c084fc'],
        [1010, 40, 48, '#4de3ff'],
        [1180, 56, -12, '#fffaf3'],
        [1330, 44, 30, '#b5c47d'],
        [1480, 58, -52, '#ffd166'],
      ].map(([x, y, r, c], i) => (
        <rect
          key={i}
          x={x as number}
          y={y as number}
          width="22"
          height="8"
          rx="4"
          fill={c as string}
          transform={`rotate(${r} ${(x as number) + 11} ${(y as number) + 4})`}
        />
      ))}
    </svg>
  );
}

/** Franja de nata en el borde inferior, más discreta. */
function GlaseadoInferior(): JSX.Element {
  return (
    <svg
      className="glaseado-abajo"
      viewBox="0 0 1600 90"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 90h1600V40c-26 0-34-22-58-22s-30 14-54 14-28-30-54-30-30 32-56 32-26-18-50-18-30 20-56 20-30-34-58-34-30 36-58 36-26-20-52-20-32 24-58 24-30-30-58-30-30 32-58 32-26-18-52-18-32 22-58 22-30-30-58-30-30 32-58 32-26-18-52-18-32 20-58 20-28-24-54-24-30 18-56 18-28-28-54-28-30 30-56 30-26-16-50-16-30 18-56 18z"
        fill="#fffaf3"
      />
    </svg>
  );
}

/* ------------------------------------------------- Partículas de caramelo */

const PARTICULAS = Array.from({ length: 14 }, (_, i) => ({
  izq: (i * 7.3 + 4) % 96,
  retardo: (i * 1.7) % 12,
  duracion: 11 + ((i * 3) % 9),
  tam: 7 + (i % 4) * 3,
  color: ['#f56b96', '#ffd166', '#b5c47d', '#4fc3d9', '#fffaf3'][i % 5]!,
  redondo: i % 3 === 0,
}));

function Particulas(): JSX.Element {
  return (
    <div className="particulas">
      {PARTICULAS.map((p, i) => (
        <span
          key={i}
          className={`particula${p.redondo ? ' redonda' : ''}`}
          style={{
            left: `${p.izq}%`,
            width: p.tam,
            height: p.redondo ? p.tam : p.tam * 0.42,
            background: p.color,
            animationDelay: `${p.retardo}s`,
            animationDuration: `${p.duracion}s`,
          }}
        />
      ))}
    </div>
  );
}
