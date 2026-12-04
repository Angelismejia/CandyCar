import { createRoot } from 'react-dom/client';
import { App } from './ui/App.js';
import { prepararInstalacion } from './pwa/instalacion.js';
import './styles.css';

// Debe escuchar `beforeinstallprompt` antes de que el navegador lo emita.
prepararInstalacion();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('No se encontró el contenedor #root');
}

/**
 * Sin StrictMode a proposito.
 *
 * En desarrollo, StrictMode monta y desmonta los efectos dos veces para
 * detectar efectos impuros. Eso esta muy bien en una app normal, pero aqui el
 * efecto de la carrera crea un contexto WebGL y un mundo 3D entero: montarlo
 * dos veces duplica texturas y mallas en la GPU y enmascara fugas reales.
 * La limpieza del motor (`RaceEngine.dispose`) si esta implementada y se puede
 * verificar entrando y saliendo de carreras.
 */
createRoot(container).render(<App />);
