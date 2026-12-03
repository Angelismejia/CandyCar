# Arquitectura de CANDY CAR

Documento pensado para alguien que llega nuevo al proyecto. Explica **por qué**
está montado así, no solo qué hay.

---

## 1. El monorepo y por qué está partido en piezas

```
apps/game/          Cliente: React + Three.js + bucle de juego
packages/shared/    Tipos, constantes, personajes, definición de pistas
packages/physics/   Simulación: kart, IA, vueltas, carrera
```

La regla que lo gobierna todo:

> **`packages/physics` y `packages/shared` no pueden importar Three.js, React,
> ni tocar el DOM.**

Parece una restricción arbitraria. No lo es: es lo que hará posible el
multijugador autoritativo del Hito 3.

Cuando llegue el servidor, este tendrá que decidir dónde está cada kart de
verdad (si no, cualquiera podría modificar su posición desde el navegador y
hacer trampas). Pero el navegador no puede esperar a que el servidor conteste
para mover tu kart: con 80 ms de latencia el juego se sentiría pegajoso. La
solución estándar es:

1. El cliente **predice**: aplica tu entrada a su propia copia de la simulación
   y te mueve al instante.
2. El servidor **decide**: aplica la misma entrada a la suya y envía el
   resultado oficial.
3. El cliente **reconcilia**: si lo suyo y lo del servidor coinciden, no pasa
   nada; si no, corrige.

Para que el paso 3 casi nunca haga falta, cliente y servidor tienen que
ejecutar **exactamente el mismo código con el mismo paso de tiempo**. Por eso
la simulación vive en un paquete neutral que corre igual en Node y en el
navegador.

---

## 2. Por qué no usamos Rapier.js

La especificación original pedía Rapier.js. Se descartó conscientemente, y esto
es lo que se ganó y lo que se perdió.

**El problema.** Rapier es un motor de cuerpos rígidos compilado a WebAssembly.
Para usarlo haría falta:

- Construir colliders de malla para los seis circuitos, en cliente y servidor.
- Cargar e inicializar WASM también en Node.
- Confiar en que dos instancias distintas del motor den resultados idénticos
  paso a paso, cosa que ningún motor de física general garantiza entre
  plataformas.

**La decisión.** `packages/physics` implementa un modelo arcade propio:
determinista, de paso fijo, sin dependencias, unas 300 líneas. Corre igual en
cualquier sitio y hay un test que verifica que dos carreras con la misma
semilla dan exactamente el mismo tiempo final.

**Lo que se pierde.** No hay cuerpos rígidos reales: un kart no puede volcar ni
caer rodando por un barranco de forma realista. Para un kart arcade eso no es
un problema, es casi una ventaja.

Si en el futuro se quisiera Rapier, solo habría que reemplazar
`packages/physics`; nada más del proyecto depende de cómo esté implementado.

---

## 3. Las pistas son splines, no mallas

Un circuito se define con **una lista de puntos de control** y nada más
(`packages/shared/src/tracks/index.ts`). De esa curva cerrada de Catmull-Rom
sale todo lo demás:

| Lo que necesitas | Cómo sale del spline |
| --- | --- |
| Malla de la carretera | Extruir una cinta de ancho fijo a lo largo de la curva |
| Bordillos y quitamiedos | La misma cinta, a otra distancia del centro |
| Checkpoints ordenados | Repartir N distancias iguales a lo largo de la vuelta |
| Progreso y posiciones | Distancia recorrida sobre la línea central |
| ¿Estoy fuera de pista? | Distancia lateral al centro mayor que el semiancho |
| Punto de respawn | El punto del spline correspondiente al último checkpoint |
| Ruta de la IA | Seguir la curva mirando hacia adelante |
| Minimapa | Proyectar la curva en 2D |

Es decir: **un circuito nuevo son 16 números y una paleta de colores**, no un
modelo 3D que alguien tenga que exportar. Y como la definición vive en
`shared`, cliente y servidor generan geometrías idénticas bit a bit.

La pieza central es `TrackGeometry` (`packages/shared/src/track.ts`), que
muestrea la curva una vez y luego responde dos preguntas muy rápido:

- `sampleAtDistance(d)`: dame el punto, la tangente y el rumbo a la distancia d.
- `project(x, z, pista)`: dado un punto del mundo, ¿a qué distancia de la línea
  central estoy y cuánto me he desviado lateralmente?

`project` recibe un **índice de pista** (el resultado del frame anterior) y solo
busca en una ventana de ±24 muestras alrededor. Sin eso habría que recorrer las
~1500 muestras de la pista para cada kart y cada frame.

---

## 4. Cómo hablan React y Three.js

Este es el punto donde más proyectos se tropiezan. La regla aquí:

> **React no se entera de los frames.**

`RaceEngine` (`apps/game/src/engine/RaceEngine.ts`) es una clase imperativa que
posee el renderer de WebGL, la escena, la cámara y la simulación. Corre su
propio bucle con `requestAnimationFrame` a 60 fps y React no interviene.

Diez veces por segundo, el motor construye una `HudSnapshot` (un objeto plano
con velocidad, posición, vuelta, tiempos, clasificación y puntos del minimapa) y
se la pasa a los suscriptores. El componente `<Hud>` se vuelve a pintar con esa
foto.

Si el HUD se redibujara a 60 fps, React estaría comparando árboles de nodos 60
veces por segundo compitiendo por el mismo presupuesto de 16 ms que necesita el
render 3D. A 10 Hz nadie nota la diferencia en un velocímetro y el coste
desaparece.

```
┌────────────────────────────┐      cada 100 ms      ┌──────────────┐
│ RaceEngine (imperativo)    │ ───── HudSnapshot ──▶ │ <Hud> (React)│
│  rAF 60 fps                │                       └──────────────┘
│  ├─ RaceSimulation.advance │
│  ├─ KartModel.update       │
│  ├─ ChaseCamera.update     │
│  └─ renderer.render        │
└────────────────────────────┘
```

---

## 5. Paso fijo: por qué la física no va a 60 fps "y ya"

`RaceSimulation.advance(dt)` **no** aplica el `dt` real del frame. Acumula el
tiempo transcurrido y ejecuta pasos de exactamente 1/60 s:

```ts
this.accumulator += realDt;
while (this.accumulator >= PHYSICS_STEP && pasos < MAX) {
  this.fixedStep(PHYSICS_STEP);
  this.accumulator -= PHYSICS_STEP;
}
```

Tres razones:

1. **Igualdad.** En un monitor de 144 Hz y en un portátil a 30 fps el kart
   acelera y frena exactamente igual.
2. **Estabilidad.** Un `dt` grande (por ejemplo tras cambiar de pestaña) haría
   que el kart atravesara paredes en un solo paso.
3. **Determinismo.** Es el requisito para que el servidor y el cliente lleguen
   al mismo resultado en el Hito 3.

El tope de pasos por frame evita la *espiral de la muerte*: si el equipo no da
abasto, el juego va a cámara lenta en vez de congelarse intentando ponerse al
día.

---

## 6. Las entradas son todas iguales

Teclado, mando, bot y (en el Hito 2) teléfono producen el mismo objeto:

```ts
interface InputState {
  steer: number;    // -1 a 1
  throttle: number; // 0 a 1
  brake: number;    // 0 a 1
  drift: boolean;
  item: boolean;
  nitro: boolean;
  respawn: boolean;
}
```

La simulación no sabe ni le importa de dónde vino. Por eso un bot puede tomar
el control de un kart humano si se desconecta su teléfono, y por eso el
teléfono podrá sustituir al teclado a mitad de carrera sin tocar la física.

Los bots (`packages/physics/src/ai.ts`) no se teletransportan ni tienen
ventajas ocultas: miran un punto del trazado por delante (más lejos cuanto más
rápido van), calculan el error de rumbo y lo convierten en volante. La
dificultad cambia la confianza en curva, la precisión del volante, la pericia
derrapando y cuánto se equivocan.

---

## 7. Validación de vueltas

Para que una vuelta cuente hay que cruzar **todos** los checkpoints en orden.
Cada kart recuerda cuál le toca; solo cuando lo supera avanza al siguiente, y
la vuelta se cierra al volver al checkpoint 0 (la meta).

Sin esto, bastaría con cruzar la línea de meta de ida y vuelta para sumar
vueltas. Hay un test que conduce marcha atrás sobre la meta durante 25 segundos
y comprueba que el contador sigue en la vuelta 1.

---

## 8. Mapa de archivos

| Archivo | Responsabilidad |
| --- | --- |
| `packages/shared/src/track.ts` | `TrackGeometry`: muestreo y proyección del spline |
| `packages/shared/src/tracks/index.ts` | Los 6 circuitos y su ambientación |
| `packages/shared/src/characters.ts` | Los 6 pilotos, estadísticas y colores |
| `packages/shared/src/types.ts` | `InputState`, `VehicleState`, `RaceProgress` |
| `packages/physics/src/vehicle.ts` | El paso de física de un kart |
| `packages/physics/src/tuning.ts` | Estadísticas (1-10) → valores físicos reales |
| `packages/physics/src/progress.ts` | Checkpoints, vueltas, posiciones, rescate |
| `packages/physics/src/ai.ts` | Conducción de los bots |
| `packages/physics/src/race.ts` | `RaceSimulation`: la carrera entera |
| `apps/game/src/engine/RaceEngine.ts` | Une física, render, cámara y entradas |
| `apps/game/src/three/trackMesh.ts` | Spline → malla de carretera |
| `apps/game/src/three/kart.ts` | Kart y piloto generados por código |
| `apps/game/src/three/environment.ts` | Cielo, luces y decorado de cada mundo |
| `apps/game/src/three/effects.ts` | Partículas con reserva fija, líneas de velocidad |
| `apps/game/src/three/camera.ts` | Las cuatro cámaras |
| `apps/game/src/input/localInput.ts` | Teclado y mando → `InputState` |

---

## 9. Lo que falta por construir

| Hito | Qué añade | Dónde encajará |
| --- | --- | --- |
| 2 | Volante por teléfono | `apps/server` (Socket.IO + QR), `apps/controller` |
| 3 | Multijugador online | `apps/server` reutilizando `RaceSimulation` |
| 4 | Objetos, campeonato, contrarreloj, garaje | `packages/shared` + `apps/game` |
| 5 | Pantalla partida, audio, optimización | `apps/game` |

Nada de lo anterior obliga a reescribir lo que ya existe: ese era el objetivo de
separar la simulación del render desde el primer día.
