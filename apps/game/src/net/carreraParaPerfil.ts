/**
 * Que se apunta en el perfil publico cuando acaba una carrera online.
 *
 * Vive aparte y sin tocar Firebase a proposito: asi se puede probar la
 * decision —cual de las filas es la mia y que sale de ella— sin cuenta, sin
 * red y sin base de datos. La escritura la hace `accountClient`.
 *
 * Lo que entra son los resultados OFICIALES, los que manda el servidor por
 * `SALA_SRV.resultados` con la carrera que ha simulado el. No se mira la
 * simulacion local: el cliente predice para que el kart no se sienta
 * pegajoso, pero un palmares no se escribe con una prediccion.
 *
 * Las carreras contra la IA no pasan por aqui, y es a proposito: corren en
 * el navegador del jugador, el servidor no las ha visto y no tiene forma de
 * comprobarlas. Se quedan en el aparato, con el monedero del garaje.
 */

import type { RaceResultRow } from '@candy-car/shared';

/** Lo que se le apunta a un perfil por una carrera. */
export interface CarreraParaPerfil {
  trackId: string;
  personaje: string;
  posicion: number;
  corredores: number;
  tiempoMs: number | null;
  mejorVueltaMs: number | null;
  monedas: number;
}

/**
 * Saca de los resultados oficiales la fila del jugador local.
 *
 * Devuelve `null` cuando no hay nada que apuntar, que no es un caso raro:
 * pasa si te caes de la sala antes de que el servidor cierre la carrera.
 */
export function carreraParaPerfil(
  filas: readonly RaceResultRow[],
  localId: string,
  trackId: string,
): CarreraParaPerfil | null {
  const mia = filas.find((f) => f.racerId === localId);
  if (!mia) return null;
  // Un bot no tiene perfil donde apuntar nada. No deberia poder pasar
  // —`localId` es el del jugador—, pero si pasara, el perfil que se tocaria
  // es el de quien esta mirando.
  if (mia.kind !== 'humano') return null;

  return {
    trackId,
    personaje: mia.characterId,
    posicion: mia.position,
    corredores: filas.length,
    tiempoMs: mia.totalTime,
    mejorVueltaMs: mia.bestLapTime,
    monedas: mia.coins,
  };
}
