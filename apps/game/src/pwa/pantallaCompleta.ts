/**
 * Pantalla completa al empezar a correr, solo en el móvil.
 *
 * En un teléfono tumbado la pantalla da 390 px de alto y la barra del
 * navegador se lleva entre 60 y 90. Es un quinto de la pantalla, y es
 * justo el quinto de abajo, donde van los controles de conducir: lo que se
 * nota es que no se ve la pista.
 *
 * Se pide **dentro del gesto** que empieza la carrera, porque los
 * navegadores no dejan entrar en pantalla completa de otra forma. Y solo
 * con el dedo: en un PC, robarle la ventana a alguien que está jugando con
 * el teclado sería una grosería, y además allí no sobra ni falta espacio.
 *
 * Si el navegador dice que no —iPhone no lo implementa en Safari— no pasa
 * nada: el juego ya se dibuja contra el alto visible (`100dvh`), así que se
 * ve entero igual, solo que más pequeño.
 */

import { tieneTactil } from '../ui/ControlesTactiles.js';

export function pantallaCompletaSiMovil(): void {
  if (!tieneTactil()) return;
  if (document.fullscreenElement) return;
  try {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  } catch {
    /* El navegador no quiere. Se juega en ventana y ya está. */
  }
}
