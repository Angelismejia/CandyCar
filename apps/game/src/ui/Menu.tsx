/**
 * Pantallas secundarias de información y ajustes.
 *
 * El menú principal vive en `MainMenu.tsx`; aquí están las pantallas a las que
 * lleva: fichas de personajes, récords y configuración.
 */

import { useEffect, useRef, useState } from 'react';
import { TRACKS, getCharacter, type TrackId } from '@candy-car/shared';
import { formatTime, loadProgression, type Settings } from '../util.js';
import { CabeceraPantalla } from './Submenus.js';
import { ErrorAvatar, procesarAvatar } from './avatar.js';
import { retratoDe } from './retratos.js';
import { accountClient } from '../net/cuentaCliente.js';

type PerfilTab = 'resumen' | 'records' | 'seguidores' | 'siguiendo' | 'amigos' | 'cuenta';

export function PerfilScreen({
  settings,
  onChange,
  onBack,
}: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onBack: () => void;
}): JSX.Element {
  const p = loadProgression();
  const personaje = getCharacter(settings.character);
  const colorKart = personaje.kartColors[settings.kartColor % personaje.kartColors.length]!;
  const nombre = settings.playerName || 'Jugador';
  const entradaArchivo = useRef<HTMLInputElement | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [tab, setTab] = useState<PerfilTab>('resumen');
  const [vistaCuenta, setVistaCuenta] = useState<'entrar' | 'crear'>('entrar');
  const [cuenta, setCuenta] = useState<import('@candy-car/shared').Sesion | null>(null);
  const [cuentaConectada, setCuentaConectada] = useState(false);
  const [usuarioCuenta, setUsuarioCuenta] = useState('');
  const [nombreCuenta, setNombreCuenta] = useState(settings.playerName || '');
  const [claveCuenta, setClaveCuenta] = useState('');
  const [enviandoCuenta, setEnviandoCuenta] = useState(false);
  const [errorCuenta, setErrorCuenta] = useState('');
  const [editarNombre, setEditarNombre] = useState(false);
  const retrato = retratoDe(personaje.id);

  useEffect(() => accountClient.subscribe((session, connected) => {
    setCuenta(session);
    setCuentaConectada(connected);
  }), []);

  const enviarCuenta = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setErrorCuenta('');
    setEnviandoCuenta(true);
    try {
      const respuesta = vistaCuenta === 'entrar'
        ? await accountClient.enter(usuarioCuenta, claveCuenta)
        : await accountClient.register({
            usuario: usuarioCuenta,
            clave: claveCuenta,
            nombre: nombreCuenta || usuarioCuenta,
            personaje: settings.character,
          });
      if (!respuesta.ok) setErrorCuenta(respuesta.error ?? 'No se pudo completar el acceso.');
      else setClaveCuenta('');
    } catch (error) {
      setErrorCuenta(error instanceof Error ? error.message : 'No se pudo contactar con el servidor.');
    } finally {
      setEnviandoCuenta(false);
    }
  };

  const elegirFoto = async (archivo: File | undefined): Promise<void> => {
    if (!archivo) return;
    setErrorFoto(null);
    setCargando(true);
    try {
      const dataUrl = await procesarAvatar(archivo);
      onChange({ avatar: dataUrl });
    } catch (e) {
      setErrorFoto(
        e instanceof ErrorAvatar ? e.message : 'No se pudo usar esa imagen. Prueba con otra.',
      );
    } finally {
      setCargando(false);
      // Permite volver a elegir el mismo archivo si hizo falta reintentar.
      if (entradaArchivo.current) entradaArchivo.current.value = '';
    }
  };

  return (
    <div className="pantalla">
      <div className="fondo-animado" />
      <div className="config perfil-config">
        <CabeceraPantalla
          titulo="Tu perfil"
          subtitulo="Tu piloto, tus carreras y tu gente"
          onBack={onBack}
        />

        <section className="panel perfil-hero-social" style={{ ['--color-piloto' as string]: colorKart }}>
          <div className="perfil-avatar-escena">
            <div className="perfil-avatar-social">
              {settings.avatar ? <img src={settings.avatar} alt={`Foto de ${nombre}`} /> : <img src={retrato.webp} alt={`Retrato de ${personaje.name}`} />}
            </div>
          </div>

          <div className="perfil-identidad">
            <span className="perfil-kicker">{cuenta ? `Cuenta · @${cuenta.perfil.usuario}` : 'Perfil local · invitado'}</span>
            {editarNombre ? (
              <label className="perfil-editar-nombre">
                <span className="hud-etiqueta">Nombre visible</span>
                <input
                  autoFocus
                  maxLength={16}
                  value={settings.playerName}
                  onChange={(event) => onChange({ playerName: event.target.value.slice(0, 16) })}
                  onBlur={() => setEditarNombre(false)}
                  onKeyDown={(event) => { if (event.key === 'Enter') setEditarNombre(false); }}
                  aria-label="Editar nombre visible"
                />
              </label>
            ) : (
              <h2>{nombre}</h2>
            )}
            <p>Corres con {personaje.name} · {personaje.specialty}</p>
            <input
              ref={entradaArchivo}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => void elegirFoto(event.target.files?.[0])}
            />
            <div className="perfil-hero-acciones">
              <button className="chip" onClick={() => entradaArchivo.current?.click()} disabled={cargando}>
                {cargando ? 'Procesando…' : settings.avatar ? 'Cambiar foto' : 'Añadir foto'}
              </button>
              <button className="boton-texto perfil-editar-boton" onClick={() => setEditarNombre(true)}>
                Editar nombre
              </button>
            </div>
            {errorFoto && <p className="perfil-error-foto" role="alert">{errorFoto}</p>}
          </div>

          <aside className="perfil-cuenta-cta">
            <span className="perfil-estado-local"><i /> Modo invitado</span>
            <strong>Conecta con tu gente</strong>
            <p>Una cuenta permitirá seguir pilotos, aceptar amistades y reunirte con tus amigos.</p>
            <button className="boton-grande perfil-conectar-boton" onClick={() => setTab('cuenta')}>
              Ver acceso a cuenta
            </button>
          </aside>
        </section>

        <div className="perfil-social-cifras" aria-label="Resumen social">
          {([
            ['seguidores', 'Seguidores'],
            ['siguiendo', 'Siguiendo'],
            ['amigos', 'Amigos'],
          ] as const).map(([destino, label]) => (
            <button className="perfil-social-cifra" key={destino} onClick={() => setTab(destino)}>
              <span aria-hidden="true">—</span>
              <small>{label}</small>
            </button>
          ))}
        </div>

        <nav className="perfil-tabs" aria-label="Secciones del perfil">
          {([
            ['resumen', 'Resumen'],
            ['records', 'Récords'],
            ['seguidores', 'Seguidores'],
            ['siguiendo', 'Siguiendo'],
            ['amigos', 'Amigos'],
            ['cuenta', 'Cuenta'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              className={`perfil-tab${tab === id ? ' activa' : ''}`}
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === 'resumen' && (
          <>
            <section className="panel">
              <div className="perfil-panel-heading">
                <h3 className="panel-titulo">Tu recorrido</h3>
                <small>Guardado en este navegador</small>
              </div>
              <div className="perfil-resumen-stats">
                <div><strong>{p.racesFinished}</strong><span>Carreras</span></div>
                <div><strong>{p.wins}</strong><span>Victorias</span></div>
                <div><strong>{p.trophies}</strong><span>Trofeos</span></div>
                <div><strong>{p.coins.toLocaleString('es-ES')}</strong><span>Monedas</span></div>
              </div>
            </section>
            <div className="perfil-social-aviso">
              <span className="perfil-aviso-icono" aria-hidden="true">i</span>
              <span><strong>Tu perfil todavía es local.</strong> Tus seguidores, seguidos y amistades aparecerán aquí cuando conectemos las cuentas. No hay datos sociales inventados.</span>
            </div>
          </>
        )}

        {tab === 'records' && (
          <section className="panel">
            <div className="perfil-panel-heading">
              <h3 className="panel-titulo">Récords por mundo</h3>
              <small>Mejores marcas de este dispositivo</small>
            </div>
            <div className="perfil-tabla-scroll">
              <table className="resultados-tabla">
                <thead><tr><th>Mundo</th><th>Mejor vuelta</th><th>Mejor carrera</th><th>Carreras</th><th>Victorias</th></tr></thead>
                <tbody>
                  {TRACKS.map((track) => {
                    const record = p.records[track.id as TrackId];
                    return <tr key={track.id}><td>{track.name}</td><td>{formatTime(record?.bestLapMs ?? null)}</td><td>{formatTime(record?.bestRaceMs ?? null)}</td><td>{record?.races ?? 0}</td><td>{record?.wins ?? 0}</td></tr>;
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {(tab === 'seguidores' || tab === 'siguiendo' || tab === 'amigos') && (
          <section className="panel perfil-vacio-social">
            <span className="perfil-vacio-sello" aria-hidden="true">♡</span>
            <span className="hud-etiqueta">Tu comunidad Candy Car</span>
            <h2>{tab === 'seguidores' ? 'Aquí verás quién te sigue' : tab === 'siguiendo' ? 'Aquí verás a quién sigues' : 'Aquí estarán tus amigos'}</h2>
            <p>La lista se activará al conectar las cuentas. Por ahora puedes jugar y conservar tu perfil local.</p>
            <button className="chip" onClick={() => setTab('cuenta')}>Conocer el acceso a cuenta</button>
          </section>
        )}

        {tab === 'cuenta' && (
          <section className="cuenta-shell" style={{ ['--color-piloto' as string]: colorKart }}>
            <div className="cuenta-showcase">
              <span className="cuenta-marca"><b>✦</b> CANDY CAR <small>RACE CLUB</small></span>
              <div className="cuenta-showcase-art">
                <span className="cuenta-orbita orbita-uno" /><span className="cuenta-orbita orbita-dos" />
                <picture><source srcSet={retrato.webp} type="image/webp" /><img src={retrato.png} alt={`${personaje.name}, tu piloto`} /></picture>
                <span className="cuenta-piloto-chip"><i /> TU PILOTO · {personaje.name.toUpperCase()}</span>
              </div>
              <div className="cuenta-showcase-copy">
                <span>LA PISTA SE DISFRUTA MÁS EN EQUIPO</span>
                <h2>Tu gente.<br />Tu próxima carrera.</h2>
                <p>Guarda tu perfil y vuelve a encontrar a tus amigos en cada mundo de Candy Car.</p>
              </div>
              <div className="cuenta-beneficios"><span>♡ <small>Amigos</small></span><span>✦ <small>Tu perfil</small></span><span>↗ <small>Carreras</small></span></div>
            </div>

            <div className="cuenta-access">
              {cuenta ? (
                <div className="cuenta-sesion-activa">
                  <span className="cuenta-check">✓</span>
                  <span className="hud-etiqueta">SESIÓN ACTIVA</span>
                  <h2>¡Qué bueno verte, {cuenta.perfil.nombre}!</h2>
                  <p>{cuentaConectada ? 'Tu cuenta está conectada. Tu piloto y tu comunidad te esperan en la pista.' : 'Tu sesión sigue guardada; vuelve a conectarte para acceder a tu comunidad.'}</p>
                  <div className={`cuenta-perfil-resumen${cuentaConectada ? '' : ' desconectada'}`}><img src={retrato.webp} alt="" /><span><strong>{cuenta.perfil.nombre}</strong><small>@{cuenta.perfil.usuario}</small></span><i>{cuentaConectada ? 'EN LÍNEA' : 'SIN CONEXIÓN'}</i></div>
                  <button className="cuenta-logout" onClick={() => void accountClient.logout()}>Cerrar sesión</button>
                </div>
              ) : (
                <>
                  <div className="cuenta-access-heading">
                    <span className="cuenta-access-kicker"><i /> ACCESO DE PILOTO</span>
                    <h2>{vistaCuenta === 'entrar' ? 'Qué bueno verte.' : 'Únete a la carrera.'}</h2>
                    <p>{vistaCuenta === 'entrar' ? 'Entra a tu cuenta y vuelve a la pista.' : 'Crea tu perfil y encuentra a tu gente.'}</p>
                  </div>
                  <div className="perfil-form-tabs" role="tablist" aria-label="Tipo de acceso">
                    <button className={vistaCuenta === 'entrar' ? 'activa' : ''} onClick={() => { setVistaCuenta('entrar'); setErrorCuenta(''); }} role="tab" aria-selected={vistaCuenta === 'entrar'}>Iniciar sesión</button>
                    <button className={vistaCuenta === 'crear' ? 'activa' : ''} onClick={() => { setVistaCuenta('crear'); setErrorCuenta(''); }} role="tab" aria-selected={vistaCuenta === 'crear'}>Crear cuenta</button>
                  </div>
                  <form className="perfil-form-preview" onSubmit={(event) => void enviarCuenta(event)}>
                    {vistaCuenta === 'crear' && <label>Nombre de piloto<input autoComplete="nickname" maxLength={20} value={nombreCuenta} onChange={(event) => setNombreCuenta(event.target.value)} placeholder="¿Cómo te llamarán?" required /></label>}
                    <label>Nombre de usuario<input autoComplete="username" minLength={3} maxLength={16} value={usuarioCuenta} onChange={(event) => setUsuarioCuenta(event.target.value)} placeholder="Tu usuario" required /></label>
                    <label>Contraseña<input autoComplete={vistaCuenta === 'crear' ? 'new-password' : 'current-password'} type="password" minLength={6} maxLength={128} value={claveCuenta} onChange={(event) => setClaveCuenta(event.target.value)} placeholder="Mínimo 6 caracteres" required /></label>
                    {errorCuenta && <p className="cuenta-error" role="alert">{errorCuenta}</p>}
                    <button className="cuenta-submit" type="submit" disabled={enviandoCuenta}>{enviandoCuenta ? 'Conectando…' : vistaCuenta === 'crear' ? 'Crear mi cuenta' : 'Entrar a Candy Car'}<span>→</span></button>
                  </form>
                  <div className="cuenta-seguridad"><span>♧</span><p>Tu contraseña se guarda protegida. Puedes seguir jugando como invitado.</p></div>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export function SettingsScreen({
  settings,
  onChange,
  onBack,
}: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onBack: () => void;
}): JSX.Element {
  const pantallaCompleta = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  return (
    <div className="pantalla">
      <div className="fondo-animado" />
      <div className="config">
        <CabeceraPantalla titulo="Configuración" onBack={onBack} />

        <div className="panel">
          <h3 className="panel-titulo">Jugador</h3>
          <input
            value={settings.playerName}
            onChange={(e) => onChange({ playerName: e.target.value.slice(0, 16) })}
            style={{ width: 'min(320px, 100%)' }}
            aria-label="Nombre del jugador"
          />
        </div>

        <div className="panel">
          <h3 className="panel-titulo">Pantalla</h3>
          <div className="hud-etiqueta">Calidad gráfica</div>
          <div className="opciones" style={{ marginTop: '0.3rem' }}>
            {(['bajo', 'medio', 'alto'] as const).map((q) => (
              <button
                key={q}
                className={`chip${settings.quality === q ? ' activo' : ''}`}
                onClick={() => onChange({ quality: q })}
              >
                {q}
              </button>
            ))}
          </div>

          <label
            style={{
              display: 'flex',
              gap: '0.5rem',
              alignItems: 'center',
              marginTop: '0.9rem',
              fontSize: '0.9rem',
              fontWeight: 700,
            }}
          >
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => onChange({ reducedMotion: e.target.checked })}
            />
            Reducir efectos de movimiento
          </label>

          <button className="chip" style={{ marginTop: '0.8rem' }} onClick={pantallaCompleta}>
            Pantalla completa
          </button>

          <p
            style={{
              fontSize: '0.76rem',
              color: 'var(--texto-suave)',
              fontWeight: 700,
              marginBottom: 0,
            }}
          >
            La calidad gráfica se guarda pero todavía no cambia el render: los ajustes de
            sombras y resolución llegan en el Hito 5.
          </p>
        </div>

        <div className="panel">
          <h3 className="panel-titulo">Sonido</h3>
          <p
            style={{
              fontSize: '0.82rem',
              color: 'var(--texto-suave)',
              marginTop: 0,
              fontWeight: 700,
            }}
          >
            El audio sintetizado llega en el Hito 5. Los controles ya guardan tu preferencia.
          </p>
          {(
            [
              ['musicVolume', 'Música'],
              ['sfxVolume', 'Efectos'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} style={{ marginBottom: '0.6rem' }}>
              <div className="hud-etiqueta">
                {label} · {Math.round(settings[key] * 100)}%
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings[key]}
                onChange={(e) => onChange({ [key]: Number(e.target.value) } as Partial<Settings>)}
                style={{ width: 'min(320px, 100%)' }}
              />
            </div>
          ))}
        </div>

        <div className="panel">
          <h3 className="panel-titulo">Controles</h3>
          <div className="ayuda-controles">
            <div>
              <span>Acelerar</span>
              <span>
                <kbd>W</kbd> <kbd>↑</kbd>
              </span>
            </div>
            <div>
              <span>Frenar / atrás</span>
              <span>
                <kbd>S</kbd> <kbd>↓</kbd>
              </span>
            </div>
            <div>
              <span>Girar</span>
              <span>
                <kbd>A</kbd> <kbd>D</kbd>
              </span>
            </div>
            <div>
              <span>Derrapar</span>
              <span>
                <kbd>Espacio</kbd>
              </span>
            </div>
            <div>
              <span>Nitro</span>
              <span>
                <kbd>Shift</kbd>
              </span>
            </div>
            <div>
              <span>Rescate</span>
              <span>
                <kbd>R</kbd>
              </span>
            </div>
            <div>
              <span>Cámara</span>
              <span>
                <kbd>C</kbd>
              </span>
            </div>
            <div>
              <span>Pausa</span>
              <span>
                <kbd>Esc</kbd>
              </span>
            </div>
          </div>
          <p
            style={{
              fontSize: '0.76rem',
              color: 'var(--texto-suave)',
              fontWeight: 700,
              marginBottom: 0,
            }}
          >
            También funcionan los mandos compatibles con la API Gamepad. Para usar el móvil como
            volante, entra en Multijugador → Conectar teléfono.
          </p>
        </div>
      </div>
    </div>
  );
}
