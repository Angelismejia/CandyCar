/**
 * Los tres presets de calidad gráfica, en un sitio y con números.
 *
 * Antes la calidad vivía suelta dentro de `RaceEngine` y movía tres cosas:
 * el suavizado de bordes, la resolución a la que se dibuja y si había
 * sombras o no. El problema era doble.
 *
 * **Las diferencias no estaban medidas.** Entre «medio» y «alto» solo
 * cambiaban la resolución (1,5× contra 2×) y el suavizado; las sombras
 * seguían calculándose en un mapa de 2048×2048 en los dos, y el decorado
 * y las partículas eran idénticos. Así que «medio» no bajaba lo que de
 * verdad cuesta en un móvil.
 *
 * El preset de serie sigue siendo «alto», también en el teléfono. Hubo un
 * rato en que se elegía solo según la máquina y a cualquier móvil le tocaba
 * «medio»; se quitó porque «medio» apaga el suavizado y baja la resolución
 * a poco más de la mitad de los píxeles, y eso en un teléfono se ve. Quien
 * quiera cambiarlo lo tiene en Configuración.
 */

export type Calidad = 'bajo' | 'medio' | 'alto';

export interface PresetCalidad {
  /** Suavizado de bordes. Es caro y en una pantalla densa se nota poco. */
  antialias: boolean;
  /** Tope de píxeles por píxel CSS. Lo que más cuesta de toda la lista. */
  pixelRatio: number;
  /** Lado del mapa de sombras. 0 = sin sombras. */
  sombras: number;
  /** Fracción del decorado del mundo que se coloca, de 0 a 1. */
  decorado: number;
  /** Fracción del tope de partículas. */
  particulas: number;
}

/*
  Donde se nota esto, y donde no.

  Lo comprobado: en un escritorio con ocho karts en pista —el caso peor de
  una carrera rapida— los tres presets van al tope de 60 fps y no se
  distinguen. Es lo esperable, y es la razon de que estos numeros no se
  puedan ajustar mirando el PC de quien los escribe: donde la maquina va
  sobrada, cualquier preset vale.

  Donde se nota es en el movil, y el porque es aritmetica, no opinion. El
  tope de resolucion se cruza con el del aparato (`Math.min`), asi que en
  un monitor de densidad 1 los tres dibujan lo mismo y el mando de la
  resolucion no hace nada; en un telefono de densidad 3 pasa a ser 1x,
  1,5x y 2x, o sea 1, 2,25 y 4 veces los pixeles. Ese es el salto grande.
  Detras va el mapa de sombras: 1024 en vez de 2048 es la cuarta parte de
  pixeles de sombra.

  Por eso los recortes van en lo que cuesta y no se mira —resolucion y
  sombras— y el decorado baja despacio: un circuito pelado parece roto, y
  bajar la calidad tiene que dejar el mismo juego, no uno peor.
*/
export const PRESETS: Record<Calidad, PresetCalidad> = {
  bajo: {
    antialias: false,
    pixelRatio: 1,
    sombras: 0,
    decorado: 0.5,
    particulas: 0.4,
  },
  medio: {
    antialias: false,
    pixelRatio: 1.5,
    // La mitad de lado es la cuarta parte de pixeles de sombra. Es el
    // recorte mas grande de la lista y el que menos se nota: la sombra de
    // un kart en movimiento no se mira de cerca.
    sombras: 1024,
    decorado: 0.8,
    particulas: 0.75,
  },
  alto: {
    antialias: true,
    pixelRatio: 2,
    sombras: 2048,
    decorado: 1,
    particulas: 1,
  },
};
