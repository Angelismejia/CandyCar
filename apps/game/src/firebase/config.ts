/**
 * Conexión con Firebase.
 *
 * Dos cosas que conviene tener claras:
 *
 * 1. **Esta configuración no es un secreto.** La `apiKey` de Firebase web
 *    viaja dentro del JavaScript que descarga cualquier visitante, así que
 *    esconderla no sirve de nada. Lo que de verdad protege los datos son las
 *    reglas de seguridad de Firestore (`firestore.rules`), que se aplican en
 *    el servidor de Google y no se pueden saltar desde el navegador.
 *
 * 2. **Firebase es opcional.** Si no hay configuración, el juego arranca
 *    igual: se puede correr, usar el volante del móvil y jugar online contra
 *    el servidor de Socket.IO. Lo único que no habrá es cuenta, amigos ni
 *    progreso guardado en la nube. Así nadie necesita un proyecto de Firebase
 *    para clonar el repositorio y ponerse a programar.
 *
 * Las contraseñas las gestiona Firebase Authentication. Nuestro código nunca
 * las ve, ni las manda, ni las guarda en ninguna parte.
 */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** true si hay configuración suficiente para hablar con Firebase. */
export const firebaseActivo = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let authInstancia: Auth | null = null;
let dbInstancia: Firestore | null = null;

function arrancar(): FirebaseApp | null {
  if (!firebaseActivo) return null;
  if (!app) {
    app = initializeApp({
      apiKey: config.apiKey!,
      authDomain: config.authDomain!,
      projectId: config.projectId!,
      storageBucket: config.storageBucket!,
      messagingSenderId: config.messagingSenderId!,
      appId: config.appId!,
    });
  }
  return app;
}

/** Devuelve el servicio de autenticación, o null si Firebase no está puesto. */
export function auth(): Auth | null {
  const a = arrancar();
  if (!a) return null;
  if (!authInstancia) authInstancia = getAuth(a);
  return authInstancia;
}

/** Devuelve la base de datos, o null si Firebase no está puesto. */
export function db(): Firestore | null {
  const a = arrancar();
  if (!a) return null;
  if (!dbInstancia) dbInstancia = getFirestore(a);
  return dbInstancia;
}

/** Mensaje para la interfaz cuando alguien intenta usar la parte social. */
export const MOTIVO_SIN_FIREBASE =
  'Las cuentas no están configuradas en esta copia del juego. ' +
  'Puedes jugar igualmente: carreras, volante del móvil y multijugador funcionan sin cuenta.';
