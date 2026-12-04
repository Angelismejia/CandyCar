/**
 * Tests del emparejamiento PC ↔ teléfono.
 *
 * Se prueban sin sockets: `PairingRegistry` es lógica pura, y eso permite
 * comprobar en milisegundos justo lo que más importa aquí, que es la
 * seguridad: que un mando no pueda conducir el kart de otro, que un código
 * caducado no sirva, que no se pueda inundar el servidor a paquetes y que
 * nada de lo que manda el móvil se crea sin comprobarlo.
 */

import { describe, expect, it } from 'vitest';
import { NEUTRAL_INPUT, type ControllerSlot } from '@candy-car/shared';
import { PairingRegistry } from '../src/pairing.js';
import { buildControllerUrl, controllerPath, resolveBaseUrl } from '../src/network.js';

const HUECOS: ControllerSlot[] = [
  { slotId: 'jugador-1', label: 'Jugador 1', takenBy: null },
  { slotId: 'jugador-2', label: 'Jugador 2', takenBy: null },
];

function nuevoRegistro(ttlMs = 10 * 60 * 1000): PairingRegistry {
  return new PairingRegistry(ttlMs);
}

function crear(reg: PairingRegistry, host = 'pc-1', huecos = HUECOS) {
  return reg.create(host, huecos, { controllerUrl: '', secure: true });
}

const entradaValida = { ...NEUTRAL_INPUT, steer: 0.5, throttle: 1 };

describe('creación de sesiones', () => {
  it('genera un código de 6 dígitos', () => {
    const { info } = crear(nuevoRegistro());
    expect(info.code).toMatch(/^\d{6}$/);
  });

  it('dos sesiones nunca comparten código', () => {
    const reg = nuevoRegistro();
    const codigos = new Set<string>();
    for (let i = 0; i < 40; i++) {
      codigos.add(crear(reg, `pc-${i}`).info.code);
    }
    expect(codigos.size).toBe(40);
  });

  it('un mismo PC solo mantiene una sesión: la nueva cierra la anterior', () => {
    const reg = nuevoRegistro();
    const primera = crear(reg, 'pc-1');
    crear(reg, 'pc-1');
    // El código viejo ya no vale.
    const intento = reg.join('movil-1', primera.info.code, 'Ana', 'sensor');
    expect(intento.ok).toBe(false);
  });
});

describe('unirse con el código', () => {
  it('un código correcto engancha el primer hueco libre', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    const r = reg.join('movil-1', info.code, 'Ana', 'sensor');
    expect(r.ok).toBe(true);
    expect(r.connection?.slotId).toBe('jugador-1');
    expect(r.connection?.token).toHaveLength(48);
  });

  it('dos móviles ocupan huecos distintos', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    const a = reg.join('movil-1', info.code, 'Ana', 'sensor');
    const b = reg.join('movil-2', info.code, 'Beto', 'tactil');
    expect(a.connection?.slotId).toBe('jugador-1');
    expect(b.connection?.slotId).toBe('jugador-2');
  });

  it('cuando no quedan huecos, se rechaza con un mensaje claro', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');
    reg.join('movil-2', info.code, 'Beto', 'sensor');
    const tercero = reg.join('movil-3', info.code, 'Caro', 'sensor');
    expect(tercero.ok).toBe(false);
    expect(tercero.error).toMatch(/huecos/i);
  });

  it('un código caducado no sirve', () => {
    const reg = nuevoRegistro(-1); // ya nacido caducado
    const { info } = crear(reg);
    const r = reg.join('movil-1', info.code, 'Ana', 'sensor');
    expect(r.ok).toBe(false);
  });

  it('tras varios intentos fallidos se bloquea a ese socket', () => {
    const reg = nuevoRegistro();
    crear(reg);
    for (let i = 0; i < 6; i++) {
      expect(reg.join('atacante', '000000', 'X', 'tactil').ok).toBe(false);
    }
    const ultimo = reg.join('atacante', '000000', 'X', 'tactil');
    expect(ultimo.error).toMatch(/demasiados intentos/i);
  });

  it('el nombre se limpia y se recorta', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    const r = reg.join('movil-1', info.code, '  <script>muy largo de verdad  ', 'sensor');
    expect(r.connection?.name).not.toContain('<');
    expect(r.connection!.name.length).toBeLessThanOrEqual(16);
  });

  it('un nombre vacío no deja el hueco sin etiqueta', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    const r = reg.join('movil-1', info.code, '   ', 'sensor');
    expect(r.connection?.name).toBe('Jugador');
  });
});

describe('reconexión con token', () => {
  it('el token recupera el mismo hueco sin volver a escanear', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    const primera = reg.join('movil-1', info.code, 'Ana', 'sensor');
    const token = primera.connection!.token;

    reg.detach('movil-1');
    const vuelta = reg.join('movil-1-nuevo', token, 'Ana', 'sensor');

    expect(vuelta.ok).toBe(true);
    expect(vuelta.connection?.slotId).toBe('jugador-1');
  });
});

describe('entradas del mando', () => {
  it('se aceptan en orden y se reenvían al hueco correcto', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');

    const r = reg.acceptInput('movil-1', 1, Date.now(), entradaValida);
    expect(r).not.toBeNull();
    expect(r!.connection.slotId).toBe('jugador-1');
    expect(r!.input.steer).toBeCloseTo(0.5, 5);
  });

  it('se descartan los paquetes repetidos o desordenados', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');

    expect(reg.acceptInput('movil-1', 5, Date.now(), entradaValida)).not.toBeNull();
    expect(reg.acceptInput('movil-1', 5, Date.now(), entradaValida)).toBeNull();
    expect(reg.acceptInput('movil-1', 3, Date.now(), entradaValida)).toBeNull();
    expect(reg.acceptInput('movil-1', 6, Date.now(), entradaValida)).not.toBeNull();
  });

  it('un mando no emparejado no puede mandar nada', () => {
    const reg = nuevoRegistro();
    crear(reg);
    expect(reg.acceptInput('desconocido', 1, Date.now(), entradaValida)).toBeNull();
  });

  it('se limita la frecuencia: nadie puede inundar el servidor', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');

    let aceptadas = 0;
    for (let i = 1; i <= 300; i++) {
      if (reg.acceptInput('movil-1', i, Date.now(), entradaValida)) aceptadas++;
    }
    // El límite es 60 por segundo; el test corre en mucho menos de un segundo.
    expect(aceptadas).toBeLessThanOrEqual(60);
    expect(aceptadas).toBeGreaterThan(50);
  });

  it('nunca se confía en los números que manda el móvil', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');

    const r = reg.acceptInput('movil-1', 1, Date.now(), {
      steer: 99,
      throttle: 50,
      brake: -3,
      drift: 'si',
      item: 1,
      nitro: null,
      respawn: {},
    });

    expect(r!.input.steer).toBe(1);
    expect(r!.input.throttle).toBe(1);
    expect(r!.input.brake).toBe(0);
    expect(r!.input.drift).toBe(false);
    expect(r!.input.item).toBe(false);
    expect(r!.input.nitro).toBe(false);
  });

  it('una entrada que no es un objeto se convierte en neutra', () => {
    const reg = nuevoRegistro();
    const { info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');
    const r = reg.acceptInput('movil-1', 1, Date.now(), 'hola');
    expect(r!.input).toEqual(NEUTRAL_INPUT);
  });

  it('al soltarse un mando, su hueco queda libre', () => {
    const reg = nuevoRegistro();
    const { session, info } = crear(reg);
    reg.join('movil-1', info.code, 'Ana', 'sensor');
    expect(session.slots[0]!.takenBy).toBe('movil-1');

    reg.detach('movil-1');
    expect(session.slots[0]!.takenBy).toBeNull();
    expect(reg.acceptInput('movil-1', 2, Date.now(), entradaValida)).toBeNull();
  });
});

describe('URL del mando', () => {
  it('con https y clientes propios sale una URL segura y de un solo origen', () => {
    const r = resolveBaseUrl({
      controllerPort: 5274,
      serverPort: 8787,
      serveClients: true,
      https: true,
    });
    expect(r.secure).toBe(true);
    expect(r.base.startsWith('https://')).toBe(true);
    expect(r.base).toContain(':8787');
    expect(buildControllerUrl(r.base, '123456', '/mando')).toContain('/mando/?c=123456');
  });

  it('sin https avisa de que no habrá volante por movimiento', () => {
    const r = resolveBaseUrl({
      controllerPort: 5274,
      serverPort: 8787,
      serveClients: false,
      https: false,
    });
    expect(r.secure).toBe(false);
    expect(r.aviso).toMatch(/sensores de movimiento|tactil|táctil/i);
  });

  it('PUBLIC_BASE_URL manda sobre todo lo demás', () => {
    const r = resolveBaseUrl({
      publicBaseUrl: 'https://mi-tunel.trycloudflare.com/',
      controllerPort: 5274,
      serverPort: 8787,
      serveClients: true,
      https: false,
    });
    expect(r.origen).toBe('PUBLIC_BASE_URL');
    expect(r.base).toBe('https://mi-tunel.trycloudflare.com');
    expect(r.secure).toBe(true);
  });

  it('en desarrollo el mando vive en la raiz del servidor de Vite', () => {
    expect(controllerPath({ serveClients: false })).toBe('/');
    expect(buildControllerUrl('http://10.0.0.5:5274', '123456', '/')).toBe(
      'http://10.0.0.5:5274/?c=123456',
    );
  });

  it('con URL publica el mando vive en /mando, lo sirva quien lo sirva', () => {
    // Es el caso de produccion: el juego y el mando los sirve Firebase
    // Hosting y el servidor de carreras vive en otro sitio. Si aqui se
    // devolviera la raiz, el QR llevaria al juego en vez de al volante.
    expect(
      controllerPath({ publicBaseUrl: 'https://candy-car.web.app', serveClients: false }),
    ).toBe('/mando');
  });

  it('la URL de ejemplo del .env no cuenta como configurada', () => {
    expect(
      controllerPath({ publicBaseUrl: 'https://cambia-esto.trycloudflare.com', serveClients: false }),
    ).toBe('/');
  });

  it('se puede forzar la ruta del mando con una variable de entorno', () => {
    expect(
      controllerPath({ publicBaseUrl: 'https://x.web.app', serveClients: true, override: '/volante' }),
    ).toBe('/volante');
  });

  it('nunca se cuela la URL de ejemplo del archivo .env', () => {
    const r = resolveBaseUrl({
      publicBaseUrl: 'https://cambia-esto.trycloudflare.com',
      controllerPort: 5274,
      serverPort: 8787,
      serveClients: true,
      https: true,
    });
    expect(r.origen).not.toBe('PUBLIC_BASE_URL');
  });
});
