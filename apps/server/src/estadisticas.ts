/**
 * Quién escribe las estadísticas de un perfil.
 *
 * La respuesta corta es: el servidor, y solo con lo que ha simulado él.
 *
 * Antes había un evento, `cuenta:registrar-carrera`, en el que el cliente
 * mandaba su puesto y sus monedas y aquí se apuntaban tal cual. Cualquiera
 * con una sesión abierta podía inventarse las victorias que quisiera con
 * cuatro líneas en la consola del navegador — y encima no lo llamaba
 * nadie, así que era una puerta abierta sin nadie que entrara por ella.
 *
 * Las carreras contra la IA no pasan por aquí a propósito: corren en el
 * navegador del jugador, el servidor no las ha visto y no tiene forma de
 * comprobarlas. Se quedan en el aparato, que es donde vive también el
 * monedero del garaje. Lo que sale en el perfil público —carreras,
 * victorias, podios y mejor vuelta— es solo lo que el servidor ha
 * simulado él mismo.
 *
 * Va en su propio módulo, y no dentro de `index.ts`, para poder probarlo:
 * importar `index.ts` levanta un servidor.
 */

import type { RaceResultRow } from '@candy-car/shared';

/** Lo que hace falta saber de un corredor para localizar su cuenta. */
export interface JugadorDeSala {
  racerId: string;
  socketId: string;
}

/** Lo que se le apunta a un perfil por una carrera. */
export interface CarreraParaPerfil {
  posicion: number;
  monedas: number;
  mejorVueltaMs: number | null;
}

/**
 * Apunta en cada perfil lo que acaba de pasar en la sala.
 *
 * Devuelve cuántas anotaciones se han hecho, que es lo que permite
 * comprobarlo desde un test sin montar sockets ni cuentas de verdad.
 *
 * Los bots se saltan, y los humanos sin cuenta también: se puede jugar
 * online sin registrarse, y entonces no hay donde apuntar nada.
 */
export function anotarResultadosEnPerfiles<Cuenta>(
  sala: {
    resultados: RaceResultRow[] | null;
    jugadores: ReadonlyMap<string, JugadorDeSala>;
  },
  cuentaDeSocket: (socketId: string) => Cuenta | undefined | null,
  registrar: (cuenta: Cuenta, datos: CarreraParaPerfil) => void,
): number {
  let anotadas = 0;
  for (const fila of sala.resultados ?? []) {
    if (fila.kind !== 'humano') continue;
    const jugador = sala.jugadores.get(fila.racerId);
    if (!jugador) continue;
    const cuenta = cuentaDeSocket(jugador.socketId);
    if (!cuenta) continue;
    registrar(cuenta, {
      posicion: fila.position,
      monedas: fila.coins,
      mejorVueltaMs: fila.bestLapTime,
    });
    anotadas++;
  }
  return anotadas;
}
