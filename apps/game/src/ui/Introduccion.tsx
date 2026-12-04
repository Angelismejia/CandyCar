interface Props {
  onJugarEnCelular: () => void;
  onUsarTelefonoComoVolante: () => void;
  onCerrar: () => void;
}

/** Guía breve que aparece la primera vez y ofrece los dos caminos para jugar. */
export function Introduccion({ onJugarEnCelular, onUsarTelefonoComoVolante, onCerrar }: Props): JSX.Element {
  return (
    <div className="intro-velo">
      <section className="intro-tarjeta" role="dialog" aria-modal="true" aria-labelledby="intro-titulo">
        <div className="intro-encabezado">
          <span className="hud-etiqueta">BIENVENIDO A CANDY CAR</span>
          <button type="button" className="intro-cerrar" onClick={onCerrar} aria-label="Cerrar introducción">×</button>
        </div>
        <h1 id="intro-titulo">¿Dónde vas a correr?</h1>
        <p>Elige cómo jugar. Puedes cambiar de opción cuando quieras desde el menú.</p>

        <div className="intro-opciones">
          <article>
            <span className="intro-icono" aria-hidden="true">📱</span>
            <h2>Jugar directamente</h2>
            <p>En el celular aparecen controles táctiles: desliza para girar y mantén GAS para acelerar. En PC puedes conducir con WASD o las flechas.</p>
            <button type="button" className="boton-grande" onClick={onJugarEnCelular}>Empezar una carrera</button>
          </article>
          <article>
            <span className="intro-icono" aria-hidden="true">🖥️</span>
            <h2>En computadora</h2>
            <p>Abre Multijugador → Conectar teléfono en la PC y escanea el QR con tu celular para usarlo como volante.</p>
            <small>Teclado: WASD o flechas · Espacio: derrape · E: objeto · Shift: nitro</small>
            <button type="button" className="boton-texto" onClick={onUsarTelefonoComoVolante}>Usar el teléfono como volante</button>
          </article>
        </div>
        <button type="button" className="intro-despues" onClick={onCerrar}>Ahora no, quiero ver el menú</button>
      </section>
    </div>
  );
}
