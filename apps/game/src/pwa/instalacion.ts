/**
 * Instalación de CANDY CAR como app (PWA).
 *
 * Android y los navegadores de escritorio avisan con `beforeinstallprompt`
 * cuando la web cumple los requisitos. Guardamos ese evento para poder lanzar
 * el diálogo del sistema desde nuestro propio botón. iPhone y iPad no emiten
 * ese evento: Apple obliga a usar Compartir → Añadir a inicio, así que ahí el
 * botón abre unas instrucciones.
 */

interface EventoInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type ResultadoInstalacion = 'aceptada' | 'rechazada' | 'manual';

let evento: EventoInstalacion | null = null;
let preparado = false;
const oyentes = new Set<() => void>();

function avisar(): void {
  for (const oyente of oyentes) oyente();
}

export function suscribirInstalacion(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function esIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const iPadEscritorio = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/i.test(ua) || iPadEscritorio;
}

export function estaInstalada(): boolean {
  if (typeof window === 'undefined') return false;
  const enApp =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches;
  const iosAntiguo = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return enApp || iosAntiguo;
}

export function eventoInstalacion(): EventoInstalacion | null {
  return evento;
}

export function hayOpcionInstalar(): boolean {
  return !estaInstalada() && (evento !== null || esIOS());
}

export async function instalar(): Promise<ResultadoInstalacion> {
  if (!evento) return 'manual';
  const pendiente = evento;
  evento = null;
  avisar();
  try {
    await pendiente.prompt();
    const eleccion = await pendiente.userChoice;
    return eleccion.outcome === 'accepted' ? 'aceptada' : 'rechazada';
  } catch {
    return 'rechazada';
  }
}

export function prepararInstalacion(): void {
  if (preparado || typeof window === 'undefined') return;
  preparado = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    evento = event as EventoInstalacion;
    avisar();
  });

  window.addEventListener('appinstalled', () => {
    evento = null;
    avisar();
  });

  const consulta = window.matchMedia('(display-mode: standalone)');
  const alCambiar = (): void => avisar();
  if (consulta.addEventListener) consulta.addEventListener('change', alCambiar);
  else consulta.addListener(alCambiar);
}
