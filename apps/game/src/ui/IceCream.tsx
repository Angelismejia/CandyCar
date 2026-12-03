/**
 * El helado protagonista del menú.
 *
 * Está dibujado como SVG generado por código en vez de ser una imagen:
 *  - Escala sin pixelarse en cualquier pantalla, de un móvil a un televisor.
 *  - Pesa unos pocos kilobytes en lugar de varios cientos.
 *  - No hay ningún archivo externo que pueda faltar al desplegar.
 *
 * Las bolas no son círculos: cada una se genera con un contorno ondulado y
 * chorretones en la parte de abajo. Un círculo perfecto se reconoce al
 * instante como «dibujo de CSS»; la irregularidad es lo que lo hace creíble.
 */

import { useId } from 'react';

interface BolaSpec {
  cy: number;
  rx: number;
  ry: number;
  color: string;
  sombra: string;
  brillo: string;
  semilla: number;
  /** Profundidad de los chorretones. */
  goteo: number;
}

const CX = 180;

/** Ruido suave y repetible: suma de senos con una semilla. */
function ondular(t: number, semilla: number, amplitud: number): number {
  return (
    Math.sin(t * 3 + semilla) * amplitud +
    Math.sin(t * 5.3 + semilla * 2.1) * amplitud * 0.45 +
    Math.sin(t * 8.7 + semilla * 0.7) * amplitud * 0.22
  );
}

/**
 * Contorno cerrado de una bola de helado.
 * Mitad superior: cúpula con ondulaciones suaves.
 * Mitad inferior: borde con chorretones que caen sobre la bola de abajo.
 */
function pathBola(b: BolaSpec): string {
  const puntos: string[] = [];
  const PASOS = 72;

  // Cúpula: de izquierda a derecha pasando por arriba.
  for (let i = 0; i <= PASOS; i++) {
    const t = i / PASOS;
    const ang = Math.PI + t * Math.PI;
    const r = 1 + ondular(t * 4, b.semilla, 0.035);
    const x = CX + Math.cos(ang) * b.rx * r;
    const y = b.cy + Math.sin(ang) * b.ry * r;
    puntos.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  // Borde inferior con chorretones, de derecha a izquierda.
  for (let i = 0; i <= PASOS; i++) {
    const t = i / PASOS;
    const x = CX + b.rx - t * b.rx * 2;
    // Los chorretones son más largos en el centro y se acortan en los bordes.
    const perfil = Math.sin(t * Math.PI) ** 0.6;
    const caida = Math.max(0, ondular(t * 6 + 1.3, b.semilla * 1.7, 1)) * b.goteo * perfil;
    const y = b.cy + b.ry * 0.55 + caida;
    puntos.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  puntos.push('Z');
  return puntos.join(' ');
}

const BOLAS: BolaSpec[] = [
  // Pistacho (arriba)
  {
    cy: 150,
    rx: 86,
    ry: 76,
    color: '#B5C47D',
    sombra: '#94A35E',
    brillo: '#D4DFA8',
    semilla: 1.2,
    goteo: 26,
  },
  // Fresa
  {
    cy: 250,
    rx: 103,
    ry: 84,
    color: '#F56B96',
    sombra: '#D44A76',
    brillo: '#FFA3BF',
    semilla: 3.7,
    goteo: 32,
  },
  // Vainilla
  {
    cy: 352,
    rx: 113,
    ry: 88,
    color: '#FFF3DF',
    sombra: '#E8D4B4',
    brillo: '#FFFFFF',
    semilla: 5.1,
    goteo: 36,
  },
  // Chocolate (abajo)
  {
    cy: 452,
    rx: 120,
    ry: 92,
    color: '#7A4328',
    sombra: '#512817',
    brillo: '#9C5C3A',
    semilla: 2.4,
    goteo: 30,
  },
];

/** Granillos de colores repartidos sobre las bolas claras. */
const GRANILLOS: { x: number; y: number; r: number; color: string }[] = [
  { x: 150, y: 120, r: 24, color: '#E83E75' },
  { x: 205, y: 139, r: -40, color: '#FFD166' },
  { x: 178, y: 108, r: 70, color: '#F56B96' },
  { x: 128, y: 152, r: 10, color: '#FFD166' },
  { x: 219, y: 112, r: -15, color: '#B5C47D' },
  { x: 142, y: 235, r: 35, color: '#FFFAF3' },
  { x: 215, y: 255, r: -25, color: '#FFD166' },
  { x: 183, y: 225, r: 60, color: '#FFFAF3' },
  { x: 245, y: 232, r: 0, color: '#B5C47D' },
  { x: 118, y: 262, r: -55, color: '#FFFAF3' },
  { x: 152, y: 335, r: 20, color: '#F56B96' },
  { x: 228, y: 352, r: -35, color: '#B5C47D' },
  { x: 192, y: 318, r: 75, color: '#FFD166' },
  { x: 122, y: 360, r: -10, color: '#E83E75' },
  { x: 255, y: 325, r: 45, color: '#F56B96' },
];

export interface IceCreamProps {
  className?: string;
  /** Desactiva la animación de flotado. */
  sinMovimiento?: boolean;
}

export function IceCream({ className, sinMovimiento }: IceCreamProps): JSX.Element {
  const id = useId().replace(/:/g, '');

  return (
    <svg
      className={`${className ?? ''}${sinMovimiento ? '' : ' helado-flota'}`}
      viewBox="0 0 360 660"
      fill="none"
      role="img"
      aria-label="Helado de cuatro bolas: pistacho, fresa, vainilla y chocolate"
    >
      <defs>
        {BOLAS.map((b, i) => (
          <radialGradient key={i} id={`${id}-bola${i}`} cx="35%" cy="28%" r="78%">
            <stop offset="0%" stopColor={b.brillo} />
            <stop offset="58%" stopColor={b.color} />
            <stop offset="100%" stopColor={b.sombra} />
          </radialGradient>
        ))}
        <linearGradient id={`${id}-cono`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#B06E35" />
          <stop offset="35%" stopColor="#E2A765" />
          <stop offset="70%" stopColor="#C98B53" />
          <stop offset="100%" stopColor="#8E5526" />
        </linearGradient>
        {/* Rejilla del barquillo */}
        <pattern
          id={`${id}-gofre`}
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="22" height="22" fill="none" />
          <path d="M0 0h22M0 0v22" stroke="#8E5526" strokeWidth="3" opacity="0.55" />
        </pattern>
      </defs>

      {/* Contorno tipo pegatina: una copia gruesa en crema por detrás de todo */}
      <g
        stroke="#FFFAF3"
        strokeWidth="22"
        strokeLinejoin="round"
        fill="#FFFAF3"
        opacity="0.97"
      >
        <path d={conoPath()} />
        {BOLAS.map((b, i) => (
          <path key={i} d={pathBola(b)} />
        ))}
      </g>

      {/* Cono */}
      <g>
        <path d={conoPath()} fill={`url(#${id}-cono)`} />
        <path d={conoPath()} fill={`url(#${id}-gofre)`} />
        <path d={conoPath()} fill="none" stroke="#7A4A20" strokeWidth="3.5" />
      </g>

      {/* Bolas, de abajo arriba para que las de arriba se superpongan */}
      {[...BOLAS].reverse().map((b) => {
        const i = BOLAS.indexOf(b);
        return (
          <g key={i}>
            <path d={pathBola(b)} fill={`url(#${id}-bola${i})`} />
            {/* Brillo superior izquierdo */}
            <ellipse
              cx={CX - b.rx * 0.42}
              cy={b.cy - b.ry * 0.45}
              rx={b.rx * 0.3}
              ry={b.ry * 0.2}
              fill="#FFFFFF"
              opacity="0.3"
              transform={`rotate(-24 ${CX - b.rx * 0.42} ${b.cy - b.ry * 0.45})`}
            />
          </g>
        );
      })}

      {/* Granillos por encima de las bolas */}
      {GRANILLOS.map((g, i) => (
        <rect
          key={i}
          x={g.x}
          y={g.y}
          width="13"
          height="5.5"
          rx="2.75"
          fill={g.color}
          transform={`rotate(${g.r} ${g.x + 6.5} ${g.y + 2.75})`}
          opacity="0.95"
        />
      ))}
    </svg>
  );
}

/** Barquillo: un trapecio con la punta redondeada. */
function conoPath(): string {
  return 'M92 486 L268 486 L196 638 Q180 660 164 638 Z';
}
