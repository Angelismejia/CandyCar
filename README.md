# 🍬 CANDY CAR

Juego de karts arcade en 3D, hecho con React, TypeScript y Three.js.
Seis pilotos, seis mundos, derrapes con mini-turbo y rivales con IA.

> **Estado:** Hitos 1 y 2 completados. Ya se puede correr contra la IA en los
> seis mundos y usar el móvil como volante inalámbrico. Pendientes los hitos 3
> a 5 (multijugador online, objetos y campeonato, pantalla partida y audio).
> El detalle exacto está en [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
> Ningún botón del menú miente: lo que todavía no existe aparece atenuado con
> la etiqueta del hito en el que llega.

---

## Arrancar el juego

Necesitas **Node.js 20 o superior**.

```bash
npm install
npm run dev:game
```

Abre **http://localhost:5273/**

El puerto es el 5273 y no el 5173 habitual de Vite, para no chocar con otros
proyectos que puedas tener levantados.

## Jugar con el móvil de volante

```bash
npm run movil
```

Compila los clientes, genera un certificado HTTPS para tu red local y arranca
**un solo servidor** con todo dentro. Luego abre `https://localhost:8787`,
acepta el aviso del certificado y entra en **Multijugador → Conectar teléfono**.

Escanea el QR con el iPhone o el Android y ya tienes volante.

> **HTTPS no es opcional aquí.** Los navegadores solo dan los sensores de
> movimiento en páginas https. Con `http://IP-local` el móvil funciona, pero
> solo con el volante táctil. Todo explicado en
> [docs/PHONE_CONTROLLER.md](docs/PHONE_CONTROLLER.md).

### Otros comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev:game` | Servidor de desarrollo del juego, con recarga en caliente |
| `npm run dev:server` | Servidor de emparejamiento (desarrollo, http) |
| `npm run dev:controller` | Servidor de desarrollo del mando del móvil |
| `npm run movil` | Todo junto por HTTPS, listo para el teléfono |
| `npm test` | 61 tests: física, vueltas, IA, sensores y emparejamiento |
| `npm run typecheck` | Comprobación de tipos de todo el monorepo |
| `npm run build` | Compilación de producción |

---

## Controles

| Tecla | Acción |
| --- | --- |
| `W` / `↑` | Acelerar |
| `S` / `↓` | Frenar y marcha atrás |
| `A` / `←` | Girar a la izquierda |
| `D` / `→` | Girar a la derecha |
| `Espacio` | Derrapar (mantener para cargar el mini-turbo) |
| `Shift` | Nitro |
| `R` | Rescate: te devuelve al último checkpoint |
| `C` | Cambiar cámara (persecución, cabina, cinemática, espectador) |
| `Esc` | Pausa |

También funcionan los mandos compatibles con la API Gamepad: stick izquierdo
para girar, gatillo derecho para acelerar, gatillo izquierdo para frenar,
botón B para derrapar.

**Truco clave:** mantén `Espacio` mientras giras para derrapar. La barra de
derrape se llena y, al soltar, suelta un mini-turbo. Las chispas cambian de
color (blanco → dorado → azul) según la carga: azul es el turbo más largo.

---

## Cómo está organizado el proyecto

Es un monorepo con *workspaces* de npm:

```
apps/
  game/            Cliente 3D: React + Three.js + el bucle de juego
  controller/      El volante del móvil (React, sensores de movimiento)
  server/          Servidor de emparejamiento (Express + Socket.IO)
packages/
  shared/          Tipos, constantes, personajes, pistas y protocolo de red
  physics/         Simulación del kart, IA, vueltas y carrera completa
docs/              Documentación técnica
```

La separación no es decorativa. `packages/physics` **no importa Three.js ni
toca el DOM**: es matemática pura. Eso es lo que permitirá, en el Hito 3, que
el mismo código corra en el servidor de Node como árbitro autoritativo del
multijugador mientras el navegador lo usa para predecir.

Más detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Los seis mundos

| Mundo | Carácter |
| --- | --- |
| **Reino de Caramelo** | Piruletas en espiral, cielo rosa y ríos de fresa |
| **Bahía Coco-Chispa** | Costa caribeña, palmeras, arena de azúcar y mar de piña |
| **Ciudad Chicle Neón** | Rascacielos de gomita y letreros de caramelo ácido |
| **Cumbres Sundae** | Conos crujientes, nieve de merengue y curvas resbaladizas |
| **Volcán Choco-Lava** | Montañas de cacao, ríos de chocolate y rampas de caramelo |
| **Vía Láctea de Confites** | Planetas dulces, anillos de azúcar y lluvia de estrellas |

Los seis están disponibles desde el principio.

## Los seis pilotos

Todos reparten **33 puntos** entre velocidad, aceleración, manejo, derrape y
defensa, así que ninguno es objetivamente mejor: cada uno los reparte distinto.

| Piloto | Especialidad | Habilidad |
| --- | --- | --- |
| **Candy** | Velocidad máxima | Candy Rush |
| **Mandy** | Derrape | Purple Drift |
| **Andy** | Aceleración | Thunder Turbo |
| **Caily** | Manejo en curva | Aqua Dash |
| **Luna** | Defensa | Lunar Shield |
| **Sol** | Resistencia y turbo | Solar Boost |

Las habilidades especiales están definidas y mostradas en la ficha de cada
piloto, pero todavía no se activan en carrera: llegan en el Hito 4 junto con
los objetos.

---

## Arte del juego

Los personajes, el logotipo y las ilustraciones viven en
`apps/game/public/img/`. Son WebP optimizados con PNG de respaldo.

**Falta un asset:** un fondo ilustrado del circuito
(`apps/game/public/img/fondo-pista.webp`, formato apaisado 1920×1080 o
superior, con montañas de helado, pista serpenteante y cielo pastel). Mientras
no exista, el lobby dibuja un escenario procedural de respaldo, hecho a
propósito con poco contraste para no competir con la interfaz. En cuanto
coloques ese archivo, el juego lo detecta solo y lo usa.

## Qué funciona hoy

- Carrera completa contra hasta 7 rivales con IA, en cualquiera de los 6 mundos.
- Física arcade con derrape, mini-turbo, nitro, plataformas de turbo, rampas,
  saltos, choques entre karts y rescate automático.
- Cuatro cámaras, HUD completo (posición, vuelta, cronómetro, mejor vuelta,
  velocímetro, nitro, minimapa, clasificación en vivo).
- Validación secuencial de checkpoints: no se puede sumar vueltas dando marcha
  atrás sobre la meta (hay un test que lo comprueba).
- Cuatro niveles de dificultad de la IA, con comportamiento distinto.
- Resultados con tiempos por vuelta y récords guardados en el navegador.
- **El móvil como volante**: emparejamiento por QR, volante por sensores con
  calibración, alternativa táctil, telemetría en la pantalla del teléfono,
  reconexión automática y corte seguro del acelerador si se pierde la señal.
- Los seis pilotos con sus ilustraciones, y karts 3D que copian sus colores y
  motivos (corazones, estrellas, lunas, cuadros) y su glaseado.

## Qué NO funciona todavía

- Multijugador online (Hito 3), objetos y campeonato (Hito 4), pantalla
  partida y audio (Hito 5).
- Las habilidades especiales de los personajes no se activan.
- La preferencia de calidad gráfica se guarda pero aún no cambia el render.

Está todo detallado, sin adornos, en
[IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
