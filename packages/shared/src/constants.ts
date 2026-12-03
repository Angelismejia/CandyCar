/** Constantes compartidas: si cliente y servidor no usan los mismos numeros, la prediccion falla. */

/** Paso fijo de la simulacion de fisica, en segundos. 60 Hz. */
export const PHYSICS_STEP = 1 / 60;

/** Maximo de pasos de fisica que acumulamos en un frame, para no congelar la pestana. */
export const MAX_PHYSICS_STEPS_PER_FRAME = 5;

/** Hz a los que el servidor avanza la simulacion autoritativa. */
export const SERVER_TICK_HZ = 30;

/** Hz a los que el servidor envia instantaneas de estado a los clientes. */
export const SNAPSHOT_HZ = 20;

/** Hz a los que el telefono manda su estado de volante. */
export const CONTROLLER_INPUT_HZ = 30;

/** Hz a los que el cliente de juego manda sus entradas al servidor. */
export const CLIENT_INPUT_HZ = 30;

/** Si no llega una entrada en este tiempo, se considera vieja y se suelta el acelerador. */
export const INPUT_STALE_MS = 500;

export const MAX_PLAYERS_PER_ROOM = 8;
export const MIN_LAPS = 1;
export const MAX_LAPS = 7;
export const DEFAULT_LAPS = 3;

/** Segundos de cuenta atras antes de que arranque la carrera. */
export const COUNTDOWN_SECONDS = 3;

/** Conversion de unidades del juego (metros/segundo) a lo que muestra el velocimetro. */
export const MS_TO_KMH = 3.6;

/** Ajuste del volante por sensores. Grados. */
export const STEERING_MAX_ANGLE_DEG = 45;
export const STEERING_DEADZONE_DEG = 3;
export const STEERING_DEFAULT_SENSITIVITY = 1;
export const STEERING_DEFAULT_SMOOTHING = 0.35;

/** Longitud del codigo de emparejamiento que se teclea a mano. */
export const PAIRING_CODE_LENGTH = 6;

export const PROGRESSION_STORAGE_KEY = 'candycar.progression.v1';
export const SETTINGS_STORAGE_KEY = 'candycar.settings.v1';
export const PROGRESSION_SCHEMA_VERSION = 1;
