/**
 * Iconos ilustrados de CANDY CAR.
 *
 * Son SVG escritos a mano, no emojis ni una librería de iconos monocromos.
 * Motivos:
 *  - Un emoji se dibuja distinto en cada sistema operativo, así que la marca
 *    del juego cambiaría de aspecto según el equipo del jugador.
 *  - Un SVG escala sin pixelarse y pesa unos pocos cientos de bytes.
 *  - Al ser código podemos darles a todos el mismo lenguaje visual: contorno
 *    de chocolate, relleno pastel, esquinas redondeadas y un brillo suave.
 */

import type { SVGProps } from 'react';

const CHOCOLATE = '#512817';

interface IconoProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function Svg({ size = 48, children, ...rest }: IconoProps): JSX.Element {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      stroke={CHOCOLATE}
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Triángulo de reproducción: la llamada a la acción principal. */
export function IconoJugar(props: IconoProps): JSX.Element {
  return (
    <Svg {...props} stroke="none">
      <path
        d="M17 11.5c0-2 2.1-3.2 3.8-2.2l18 11.2c1.6 1 1.6 3.3 0 4.3l-18 11.2c-1.7 1-3.8-.2-3.8-2.2z"
        fill="#FFFAF3"
      />
      <path
        d="M17 11.5c0-2 2.1-3.2 3.8-2.2l18 11.2c1.6 1 1.6 3.3 0 4.3l-18 11.2c-1.7 1-3.8-.2-3.8-2.2z"
        fill="rgba(255,255,255,0.45)"
      />
    </Svg>
  );
}

/** Casco de piloto, para la selección de personajes. */
export function IconoCasco(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path
        d="M7 28a17 17 0 0 1 34 0v4a3 3 0 0 1-3 3H21l-11-3a4 4 0 0 1-3-4z"
        fill="#FFF3DF"
      />
      {/* Franja decorativa rosa */}
      <path d="M24 11c5 4 8 10 8.5 17" stroke="#F56B96" strokeWidth={4} />
      <path d="M30 12.5c3.4 3.6 5.3 8.6 5.6 14.5" stroke="#E83E75" strokeWidth={3} />
      {/* Visera */}
      <path d="M11 27a13 13 0 0 1 24-5l-1.6 7.5-21 1.5z" fill="#512817" opacity={0.85} />
      <path d="M11 27a13 13 0 0 1 24-5" />
      <path d="M10 31.5h26" />
    </Svg>
  );
}

/** Heladería: fachada con toldo a rayas. */
export function IconoTienda(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M9 20h30v18a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z" fill="#FFF3DF" />
      {/* Toldo */}
      <path d="M6 11h36v9H6z" fill="#FFFAF3" />
      <path d="M12 11v9M18 11v9M24 11v9M30 11v9M36 11v9" stroke="#F56B96" strokeWidth={3.4} />
      <path d="M6 11h36v9H6z" />
      {/* Puerta */}
      <path d="M19 40V28a5 5 0 0 1 10 0v12" fill="#F56B96" />
      <path d="M19 40V28a5 5 0 0 1 10 0v12" />
      <circle cx={26.5} cy={34} r={1.3} fill={CHOCOLATE} stroke="none" />
      {/* Ventanas */}
      <rect x={11.5} y={24} width={5} height={5} rx={1.4} fill="#B5C47D" />
      <rect x={31.5} y={24} width={5} height={5} rx={1.4} fill="#B5C47D" />
    </Svg>
  );
}

/** Trofeo dorado con hojas de laurel. */
export function IconoTrofeo(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      {/* Laurel */}
      <path d="M11 20c-3 2-4 6-3 10" stroke="#B5C47D" strokeWidth={3} />
      <path d="M8.5 23c-2 0-3.4 1-4 2.6M8.4 28c-2 .2-3.3 1.3-3.8 2.9" stroke="#B5C47D" />
      <path d="M37 20c3 2 4 6 3 10" stroke="#B5C47D" strokeWidth={3} />
      <path d="M39.5 23c2 0 3.4 1 4 2.6M39.6 28c2 .2 3.3 1.3 3.8 2.9" stroke="#B5C47D" />
      {/* Copa */}
      <path d="M15 9h18v9a9 9 0 0 1-18 0z" fill="#FFD166" />
      <path d="M15 9h18v9a9 9 0 0 1-18 0z" />
      <path d="M15 12h-4a5 5 0 0 0 5 5M33 12h4a5 5 0 0 1-5 5" />
      <path d="M24 27v6" />
      <path d="M17 39c0-3.3 3.1-6 7-6s7 2.7 7 6z" fill="#C98B53" />
      <path d="M17 39c0-3.3 3.1-6 7-6s7 2.7 7 6z" />
      <path
        d="m24 13.2 1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z"
        fill="#FFFAF3"
        stroke="none"
      />
    </Svg>
  );
}

/** Mando de videojuegos. */
export function IconoMando(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path
        d="M13.5 17h21a8.5 8.5 0 0 1 8.3 10.3l-1.4 6.4A5 5 0 0 1 33 35.4L30 31H18l-3 4.4a5 5 0 0 1-8.4-1.7l-1.4-6.4A8.5 8.5 0 0 1 13.5 17z"
        fill="#FFF3DF"
      />
      <path
        d="M13.5 17h21a8.5 8.5 0 0 1 8.3 10.3l-1.4 6.4A5 5 0 0 1 33 35.4L30 31H18l-3 4.4a5 5 0 0 1-8.4-1.7l-1.4-6.4A8.5 8.5 0 0 1 13.5 17z"
      />
      <path d="M13 21.5v6M10 24.5h6" stroke="#F56B96" strokeWidth={3} />
      <circle cx={33} cy={23} r={2} fill="#B5C47D" stroke="none" />
      <circle cx={37} cy={27} r={2} fill="#E83E75" stroke="none" />
    </Svg>
  );
}

/** Garaje con un kart dentro. */
export function IconoGarage(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M6 21 24 9l18 12v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#FFF3DF" />
      <path d="M6 21 24 9l18 12v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
      {/* Kart */}
      <path d="M13 34h22l-2.5-6h-17z" fill="#F56B96" />
      <path d="M13 34h22l-2.5-6h-17z" />
      <path d="M18.5 28.5l1.5-3.5h8l1.5 3.5" fill="#FFFAF3" />
      <circle cx={17} cy={35.5} r={2.6} fill="#512817" stroke="none" />
      <circle cx={31} cy={35.5} r={2.6} fill="#512817" stroke="none" />
    </Svg>
  );
}

/** Barras de estadísticas, para los récords. */
export function IconoRecords(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M8 39h32" />
      <rect x={11} y={26} width={7} height={13} rx={2.4} fill="#B5C47D" />
      <rect x={20.5} y={15} width={7} height={24} rx={2.4} fill="#F56B96" />
      <rect x={30} y={21} width={7} height={18} rx={2.4} fill="#FFD166" />
    </Svg>
  );
}

/** Regalo, para las recompensas. */
export function IconoRegalo(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x={8} y={20} width={32} height={19} rx={3} fill="#FFF3DF" />
      <rect x={6} y={14} width={36} height={8} rx={2.6} fill="#FFFAF3" />
      <path d="M24 14v25" stroke="#F56B96" strokeWidth={4} />
      <path
        d="M24 14c-4.5 0-8-1.4-8-4s3.4-3.4 5.4-2C23 9.3 24 12 24 14zM24 14c4.5 0 8-1.4 8-4s-3.4-3.4-5.4-2C25 9.3 24 12 24 14z"
        fill="#E83E75"
      />
      <path
        d="M24 14c-4.5 0-8-1.4-8-4s3.4-3.4 5.4-2C23 9.3 24 12 24 14zM24 14c4.5 0 8-1.4 8-4s-3.4-3.4-5.4-2C25 9.3 24 12 24 14z"
      />
      <rect x={6} y={14} width={36} height={8} rx={2.6} />
      <rect x={8} y={20} width={32} height={19} rx={3} />
    </Svg>
  );
}

/** Bandera de cuadros: carrera rápida. */
export function IconoBandera(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 8v33" strokeWidth={3.2} />
      <path d="M12 10h25v16H12z" fill="#FFFAF3" />
      <path d="M12 10h6.2v5.3H12zM24.5 10h6.2v5.3h-6.2zM18.2 15.3h6.3v5.4h-6.3zM30.7 15.3H37v5.4h-6.3zM12 20.7h6.2V26H12zM24.5 20.7h6.2V26h-6.2z" fill={CHOCOLATE} stroke="none" />
      <path d="M12 10h25v16H12z" />
    </Svg>
  );
}

/** Carretera serpenteante: conducción libre. */
export function IconoCarretera(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M17 41c0-10 14-12 14-22 0-5-3-8-7-8" stroke="#C98B53" strokeWidth={11} strokeLinecap="round" />
      <path
        d="M17 41c0-10 14-12 14-22 0-5-3-8-7-8"
        stroke="#FFFAF3"
        strokeWidth={2.2}
        strokeDasharray="4 5"
      />
    </Svg>
  );
}

/** Cronómetro: contrarreloj. */
export function IconoCronometro(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx={24} cy={27} r={14} fill="#FFF3DF" />
      <circle cx={24} cy={27} r={14} />
      <path d="M19 7h10M24 7v6" />
      <path d="M24 19v8l5 4" stroke="#E83E75" strokeWidth={3} />
      <path d="m36 14 3.5-3.5" />
    </Svg>
  );
}

/** Cono de entrenamiento. */
export function IconoEntrenamiento(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M24 8 36 36H12z" fill="#F56B96" />
      <path d="M18.5 22h11M16 29h16" stroke="#FFFAF3" strokeWidth={3.4} />
      <path d="M24 8 36 36H12z" />
      <rect x={7} y={36} width={34} height={5} rx={2.4} fill="#FFF3DF" />
      <rect x={7} y={36} width={34} height={5} rx={2.4} />
    </Svg>
  );
}

/** Teléfono haciendo de volante. */
export function IconoTelefono(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x={14} y={6} width={20} height={34} rx={4} fill="#FFF3DF" />
      <rect x={14} y={6} width={20} height={34} rx={4} />
      <circle cx={24} cy={23} r={6.5} stroke="#F56B96" strokeWidth={3} />
      <path d="M24 16.5v13M17.5 23h13" stroke="#F56B96" strokeWidth={2.4} />
      <path d="M21 9.5h6" />
      <path d="M38 16c2.5 2.6 2.5 10.4 0 13M10 16c-2.5 2.6-2.5 10.4 0 13" stroke="#B5C47D" />
    </Svg>
  );
}

/** Moneda del juego. */
export function IconoMoneda(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx={24} cy={24} r={16} fill="#FFD166" />
      <circle cx={24} cy={24} r={16} />
      <circle cx={24} cy={24} r={11} stroke="#C98B53" strokeWidth={2} />
      <path d="M24 16v16M20 20h6a3.4 3.4 0 0 1 0 7h-5a3.5 3.5 0 0 0 0 7h6" strokeWidth={2.6} />
    </Svg>
  );
}

/** Trofeo pequeño para la barra superior. */
export function IconoCopa(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M16 10h16v8a8 8 0 0 1-16 0z" fill="#FFD166" />
      <path d="M16 10h16v8a8 8 0 0 1-16 0z" />
      <path d="M16 13h-4a4.5 4.5 0 0 0 4.5 4.5M32 13h4a4.5 4.5 0 0 1-4.5 4.5" />
      <path d="M24 26v5M18 38c0-3 2.7-5 6-5s6 2 6 5z" fill="#C98B53" />
      <path d="M24 26v5M18 38c0-3 2.7-5 6-5s6 2 6 5z" />
    </Svg>
  );
}

/** Campana de notificaciones. */
export function IconoCampana(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path
        d="M24 7a11 11 0 0 1 11 11v8l3 5a1.6 1.6 0 0 1-1.4 2.4H11.4A1.6 1.6 0 0 1 10 31l3-5v-8A11 11 0 0 1 24 7z"
        fill="#FFF3DF"
      />
      <path
        d="M24 7a11 11 0 0 1 11 11v8l3 5a1.6 1.6 0 0 1-1.4 2.4H11.4A1.6 1.6 0 0 1 10 31l3-5v-8A11 11 0 0 1 24 7z"
      />
      <path d="M20 37a4 4 0 0 0 8 0" />
    </Svg>
  );
}

/** Engranaje de configuración. */
export function IconoEngranaje(props: IconoProps): JSX.Element {
  return (
    <Svg {...props}>
      <path
        d="M24 8.5c1 0 1.9.7 2.1 1.7l.5 2.4c.9.3 1.7.7 2.5 1.2l2.2-1a2.2 2.2 0 0 1 2.7.8l1.6 2.7a2.2 2.2 0 0 1-.5 2.8l-1.9 1.5c.1.5.1 1 .1 1.4s0 .9-.1 1.4l1.9 1.5c.8.6 1 1.8.5 2.8l-1.6 2.7c-.5.9-1.7 1.3-2.7.8l-2.2-1c-.8.5-1.6.9-2.5 1.2l-.5 2.4a2.2 2.2 0 0 1-2.1 1.7h-3.1a2.2 2.2 0 0 1-2.1-1.7l-.5-2.4c-.9-.3-1.7-.7-2.5-1.2l-2.2 1c-1 .5-2.2.1-2.7-.8l-1.6-2.7a2.2 2.2 0 0 1 .5-2.8l1.9-1.5c-.1-.5-.1-1-.1-1.4s0-.9.1-1.4L10 19.1a2.2 2.2 0 0 1-.5-2.8l1.6-2.7c.5-.9 1.7-1.3 2.7-.8l2.2 1c.8-.5 1.6-.9 2.5-1.2l.5-2.4a2.2 2.2 0 0 1 2.1-1.7z"
        fill="#FFF3DF"
      />
      <path
        d="M24 8.5c1 0 1.9.7 2.1 1.7l.5 2.4c.9.3 1.7.7 2.5 1.2l2.2-1a2.2 2.2 0 0 1 2.7.8l1.6 2.7a2.2 2.2 0 0 1-.5 2.8l-1.9 1.5c.1.5.1 1 .1 1.4s0 .9-.1 1.4l1.9 1.5c.8.6 1 1.8.5 2.8l-1.6 2.7c-.5.9-1.7 1.3-2.7.8l-2.2-1c-.8.5-1.6.9-2.5 1.2l-.5 2.4a2.2 2.2 0 0 1-2.1 1.7h-3.1a2.2 2.2 0 0 1-2.1-1.7l-.5-2.4c-.9-.3-1.7-.7-2.5-1.2l-2.2 1c-1 .5-2.2.1-2.7-.8l-1.6-2.7a2.2 2.2 0 0 1 .5-2.8l1.9-1.5c-.1-.5-.1-1-.1-1.4s0-.9.1-1.4L10 19.1a2.2 2.2 0 0 1-.5-2.8l1.6-2.7c.5-.9 1.7-1.3 2.7-.8l2.2 1c.8-.5 1.6-.9 2.5-1.2l.5-2.4a2.2 2.2 0 0 1 2.1-1.7z"
      />
      <circle cx={23.9} cy={23.3} r={5} fill="#F56B96" />
      <circle cx={23.9} cy={23.3} r={5} />
    </Svg>
  );
}

/** Flecha de volver. */
export function IconoVolver(props: IconoProps): JSX.Element {
  return (
    <Svg {...props} strokeWidth={3.4}>
      <path d="M29 12 17 24l12 12" />
    </Svg>
  );
}
