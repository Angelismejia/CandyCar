/**
 * Progreso del jugador en la nube: historial de carreras, logros,
 * desbloqueos y estadísticas.
 *
 * Qué se guarda aquí y qué no:
 *
 * - **En la nube** va lo que debe sobrevivir a cambiar de dispositivo y lo
 *   que otros pueden ver: carreras, victorias, mejor vuelta, logros y lo que
 *   llevas desbloqueado.
 * - **En el navegador** (`localStorage`) se quedan las preferencias: volumen,
 *   calidad gráfica, último piloto elegido. Son cosas de ese equipo concreto
 *   y no tiene sentido sincronizarlas ni pagar una escritura por ellas.
 *
 * El plan gratuito de Firestore tiene un límite diario de escrituras, así que
 * se escribe lo justo: una por carrera terminada, y los logros solo cuando
 * se consiguen de verdad.
 */

import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './config.js';
import type { Resultado } from './cuenta.js';

export interface CarreraGuardada {
  id: string;
  trackId: string;
  personaje: string;
  posicion: number;
  corredores: number;
  tiempoMs: number | null;
  mejorVueltaMs: number | null;
  monedas: number;
  modo: 'rapida' | 'online' | 'libre' | 'campeonato' | 'contrarreloj';
  fecha: number;
}

export interface Logro {
  id: string;
  nombre: string;
  descripcion: string;
  /** Qué tiene que pasar para conseguirlo. */
  comprueba: (resumen: ResumenJugador) => boolean;
}

export interface ResumenJugador {
  carreras: number;
  victorias: number;
  podios: number;
  monedas: number;
  mejorVueltaMs: number | null;
  mundosGanados: Set<string>;
}

/**
 * Catálogo de logros.
 *
 * Están pensados para premiar jugar, no para premiar insistir: el más duro
 * pide ganar en los seis mundos, que se consigue conociendo los circuitos y
 * no repitiendo el mismo mil veces.
 */
export const LOGROS: Logro[] = [
  {
    id: 'primera-carrera',
    nombre: 'Primera vuelta',
    descripcion: 'Termina tu primera carrera.',
    comprueba: (r) => r.carreras >= 1,
  },
  {
    id: 'primera-victoria',
    nombre: 'Sabor a victoria',
    descripcion: 'Gana una carrera.',
    comprueba: (r) => r.victorias >= 1,
  },
  {
    id: 'podio-cinco',
    nombre: 'Habitual del podio',
    descripcion: 'Acaba cinco veces entre los tres primeros.',
    comprueba: (r) => r.podios >= 5,
  },
  {
    id: 'diez-carreras',
    nombre: 'Kilómetros en las ruedas',
    descripcion: 'Termina diez carreras.',
    comprueba: (r) => r.carreras >= 10,
  },
  {
    id: 'cien-monedas',
    nombre: 'Hucha llena',
    descripcion: 'Junta cien monedas.',
    comprueba: (r) => r.monedas >= 100,
  },
  {
    id: 'vuelta-rapida',
    nombre: 'Relámpago de caramelo',
    descripcion: 'Haz una vuelta por debajo de 1:10.',
    comprueba: (r) => r.mejorVueltaMs !== null && r.mejorVueltaMs < 70_000,
  },
  {
    id: 'seis-mundos',
    nombre: 'Vuelta al mundo dulce',
    descripcion: 'Gana al menos una carrera en cada uno de los seis mundos.',
    comprueba: (r) => r.mundosGanados.size >= 6,
  },
];

// ---------------------------------------------------------------------------
// Carreras
// ---------------------------------------------------------------------------

/**
 * Guarda una carrera y actualiza las estadísticas del perfil.
 *
 * Las estadísticas se suman con `increment`, que hace la cuenta en el
 * servidor. Leer, sumar y escribir desde el navegador perdería carreras si se
 * terminan dos a la vez en dos dispositivos.
 */
export async function guardarCarrera(
  uid: string,
  carrera: Omit<CarreraGuardada, 'id' | 'fecha'>,
): Promise<Resultado<string>> {
  const base = db();
  if (!base) return { ok: false, error: 'Sin conexión con las cuentas.' };

  try {
    const ref = doc(collection(base, 'perfiles', uid, 'carreras'));
    const lote = writeBatch(base);

    lote.set(ref, { ...carrera, fecha: Date.now(), creado: serverTimestamp() });

    const cambios: Record<string, unknown> = {
      'stats.carreras': increment(1),
      'stats.monedas': increment(Math.max(0, Math.min(999, Math.floor(carrera.monedas)))),
      actualizado: serverTimestamp(),
    };
    if (carrera.posicion === 1) cambios['stats.victorias'] = increment(1);
    if (carrera.posicion <= 3) cambios['stats.podios'] = increment(1);
    lote.update(doc(base, 'perfiles', uid), cambios);

    await lote.commit();

    // La mejor vuelta no se puede hacer con `increment`: hay que comparar.
    // Se escribe aparte y solo cuando de verdad mejora.
    if (carrera.mejorVueltaMs !== null && carrera.mejorVueltaMs > 0) {
      await mejorarVuelta(uid, carrera.mejorVueltaMs);
    }

    return { ok: true, dato: ref.id };
  } catch {
    return { ok: false, error: 'No se pudo guardar la carrera.' };
  }
}

async function mejorarVuelta(uid: string, vueltaMs: number): Promise<void> {
  const base = db();
  if (!base) return;
  const { getDoc } = await import('firebase/firestore');
  const actual = await getDoc(doc(base, 'perfiles', uid));
  const mejor = actual.data()?.stats?.mejorVueltaMs as number | null | undefined;
  if (mejor === null || mejor === undefined || vueltaMs < mejor) {
    await updateDoc(doc(base, 'perfiles', uid), {
      'stats.mejorVueltaMs': Math.round(vueltaMs),
    });
  }
}

export async function historialCarreras(uid: string, tope = 20): Promise<CarreraGuardada[]> {
  const base = db();
  if (!base) return [];
  const consulta = query(
    collection(base, 'perfiles', uid, 'carreras'),
    orderBy('fecha', 'desc'),
    limit(tope),
  );
  const resultado = await getDocs(consulta);
  return resultado.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CarreraGuardada, 'id'>) }));
}

// ---------------------------------------------------------------------------
// Logros
// ---------------------------------------------------------------------------

export async function logrosConseguidos(uid: string): Promise<Set<string>> {
  const base = db();
  if (!base) return new Set();
  const resultado = await getDocs(collection(base, 'perfiles', uid, 'logros'));
  return new Set(resultado.docs.map((d) => d.id));
}

/**
 * Comprueba qué logros nuevos tocan y los guarda.
 * Devuelve solo los recién conseguidos, para poder enseñarlos en pantalla.
 */
export async function revisarLogros(uid: string, resumen: ResumenJugador): Promise<Logro[]> {
  const base = db();
  if (!base) return [];

  const yaTengo = await logrosConseguidos(uid);
  const nuevos = LOGROS.filter((l) => !yaTengo.has(l.id) && l.comprueba(resumen));
  if (nuevos.length === 0) return [];

  const lote = writeBatch(base);
  for (const logro of nuevos) {
    lote.set(doc(base, 'perfiles', uid, 'logros', logro.id), {
      conseguido: Date.now(),
      creado: serverTimestamp(),
    });
  }
  await lote.commit();
  return nuevos;
}

// ---------------------------------------------------------------------------
// Desbloqueos
// ---------------------------------------------------------------------------

export type TipoDesbloqueo = 'color' | 'piloto' | 'estela' | 'rueda';

export async function desbloqueos(uid: string): Promise<{ id: string; tipo: TipoDesbloqueo }[]> {
  const base = db();
  if (!base) return [];
  const resultado = await getDocs(collection(base, 'perfiles', uid, 'desbloqueos'));
  return resultado.docs.map((d) => ({
    id: d.id,
    tipo: (d.data().tipo ?? 'color') as TipoDesbloqueo,
  }));
}

export async function desbloquear(
  uid: string,
  id: string,
  tipo: TipoDesbloqueo,
): Promise<Resultado> {
  const base = db();
  if (!base) return { ok: false };
  try {
    await setDoc(doc(base, 'perfiles', uid, 'desbloqueos', id), {
      tipo,
      conseguido: Date.now(),
      creado: serverTimestamp(),
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'No se pudo guardar el desbloqueo.' };
  }
}
