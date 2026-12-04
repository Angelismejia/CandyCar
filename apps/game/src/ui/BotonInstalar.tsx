import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  esIOS,
  estaInstalada,
  eventoInstalacion,
  instalar,
  suscribirInstalacion,
} from '../pwa/instalacion.js';

type Variante = 'menu' | 'panel';

/**
 * Botón para instalar CANDY CAR como app.
 *
 * En Android y escritorio lanza el diálogo nativo. En iPhone no existe ese
 * diálogo: abre una explicación de Compartir → Añadir a inicio. Si la app ya
 * se está usando instalada, el botón desaparece.
 */
export function BotonInstalar({ variante = 'menu' }: { variante?: Variante }): JSX.Element | null {
  const [, refrescar] = useState(0);
  const [ayuda, setAyuda] = useState(false);
  const [estado, setEstado] = useState<'listo' | 'instalando'>('listo');

  useEffect(() => suscribirInstalacion(() => refrescar((n) => n + 1)), []);

  useEffect(() => {
    if (!ayuda) return undefined;
    const alTeclear = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setAyuda(false);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [ayuda]);

  if (estaInstalada()) return null;

  const dialogoNativo = eventoInstalacion() !== null;
  const ios = esIOS();
  if (!dialogoNativo && !ios) return null;

  const pulsar = async (): Promise<void> => {
    if (!dialogoNativo) {
      setAyuda(true);
      return;
    }
    setEstado('instalando');
    await instalar();
    setEstado('listo');
  };

  const etiqueta = ios ? 'Añadir a inicio' : estado === 'instalando' ? 'Abriendo…' : 'Instalar app';

  return (
    <>
      <button
        type="button"
        className={`boton-instalar boton-instalar--${variante}`}
        onClick={() => void pulsar()}
        disabled={estado === 'instalando'}
      >
        <IconoInstalar />
        <span>{etiqueta}</span>
      </button>
      {ayuda ? createPortal(<AyudaInstalar onCerrar={() => setAyuda(false)} />, document.body) : null}
    </>
  );
}

function AyudaInstalar({ onCerrar }: { onCerrar: () => void }): JSX.Element {
  return (
    <div
      className="instalar-ayuda"
      role="dialog"
      aria-modal="true"
      aria-labelledby="instalar-titulo"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCerrar();
      }}
    >
      <div className="instalar-ayuda-caja">
        <h3 id="instalar-titulo">Añadir Candy Car a inicio</h3>
        <p>En iPhone o iPad, Safari no muestra un botón automático. Se hace así:</p>
        <ol>
          <li>
            Abre esta página en <b>Safari</b>.
          </li>
          <li>
            Toca <b>Compartir</b> (el cuadrado con la flecha hacia arriba).
          </li>
          <li>
            Elige <b>Añadir a inicio</b> y toca <b>Añadir</b>.
          </li>
        </ol>
        <p className="instalar-ayuda-nota">
          Se abrirá a pantalla completa como una app. Si te pide entrar de nuevo, inicia sesión una
          vez dentro del icono; después se mantiene.
        </p>
        <button type="button" className="instalar-ayuda-cerrar" onClick={onCerrar}>
          Entendido
        </button>
      </div>
    </div>
  );
}

function IconoInstalar(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}
