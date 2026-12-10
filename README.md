<div align="center">

<a href="https://candy-car-39eec.web.app">
  <img src="apps/game/public/img/logo-candy-car.png" alt="CANDY CAR" width="400">
</a>

**Juego de karts arcade en 3D para navegador.**
Física propia, multijugador con servidor autoritativo y tu teléfono como volante.

[![CI](https://github.com/Angelismejia/CandyCar-/actions/workflows/ci.yml/badge.svg)](https://github.com/Angelismejia/CandyCar-/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-110%20✓-brightgreen)
![TypeScript](https://img.shields.io/badge/TypeScript-estricto-3178c6)
![Licencia](https://img.shields.io/badge/licencia-MIT-blue)

### [▶ JUGAR AHORA](https://candy-car-39eec.web.app) · sin instalar nada

<img src="docs/img/carrera.png" alt="Una carrera en el Reino de Caramelo" width="780">

</div>

<div align="center">

[Pruébalo en 30 segundos](#pruébalo-en-30-segundos) ·
[En números](#el-proyecto-en-números) ·
[Qué tiene](#qué-tiene) ·
[Cómo está hecho](#cómo-está-hecho) ·
[Cómo está probado](#cómo-está-probado) ·
[Dónde vive](#dónde-vive) ·
[Seguridad](#contraseñas-y-seguridad) ·
[Jugar](#jugar) ·
[Configuración](#configuración) ·
[Comandos](#comandos) ·
[Qué falta](#qué-falta)

</div>

---

## Pruébalo en 30 segundos

Abre **[candy-car-39eec.web.app](https://candy-car-39eec.web.app)** y conduce con
`WASD`. Si quieres ir a lo que tiene de interesante, en este orden:

| Qué probar | Dónde | Qué hay detrás |
|---|---|---|
| **Correr contra la IA** | Jugar → Carrera rápida | Física propia y determinista, a paso fijo de 1/60 s |
| **El móvil como volante** | Multijugador → Conectar teléfono | QR, `https` con certificado propio y sensores de movimiento |
| **Modo fiesta** | Multijugador → Modo fiesta | Hasta 4 móviles en un monitor, a pantalla partida |
| **Multijugador online** | Multijugador → Online | Salas de 8: el servidor manda, el cliente predice |

<div align="center">
<img src="docs/img/modo-fiesta.png" alt="Modo fiesta a cuatro, pantalla partida" width="780">
<br><sub><b>Modo fiesta.</b> Cuatro móviles en un monitor, cada uno con su cámara y sus propios datos.</sub>
</div>

---

## El proyecto en números

| | |
|---|---|
| **23.200 líneas** de TypeScript estricto | en 86 archivos. Ni un `any`, ni un `@ts-ignore` |
| **110 tests** | sobre física, habilidades, objetos, monedas, obstáculos, calidad gráfica, emparejado y estadísticas |
| **5 paquetes** | 3 aplicaciones y 2 librerías, en un monorepo con workspaces |
| **0,26 s** para abrir, **848 KB** de JavaScript | bajados desde 2.632 KB, midiendo en el navegador |
| **6 mundos · 6 pilotos · 7 objetos** | y hasta 8 corredores por sala |

---

## Qué tiene

| | |
|---|---|
| 🏁 **6 mundos** | Reino de Caramelo · Paraíso Caribeño · Ciudad Neón · Montañas de Helado · Volcán de Chocolate · Ruta Galaxia |
| 🎮 **5 modos** | Carrera rápida · Campeonato por puntos · Contrarreloj con fantasma · Conducción libre · Entrenamiento guiado |
| 🏎️ **6 pilotos** | Cada uno con su kart, su manejo y su habilidad especial |
| ⚡ **Habilidad por piloto** | Candy Rush, Purple Drift, Thunder Turbo, Aqua Dash, Lunar Shield y Solar Boost. Cada una con su duración y su recarga, con la tecla `Q` o su botón en el móvil |
| 💨 **Derrape con carga** | Aguanta el derrape y suelta para el mini-turbo |
| ✈️ **Planeador** | Rampas que te lanzan y planeas hasta caer |
| 🏪 **Garaje** | Las monedas que recoges compran los colores de kart de cada piloto |
| 🔊 **Sonido sintetizado** | Motor que sigue a las revoluciones, derrape, objetos, turbo y cuenta atrás. Sin un solo fichero de audio que descargar |
| 🎁 **7 objetos** | Repartidos según tu posición: quien va último recibe ataque, quien va primero defensa |
| 🤖 **Rivales con IA** | Siguen la trazada, derrapan y usan objetos |
| 🌐 **Multijugador** | Salas con código de 5 letras, hasta 8 corredores, servidor con autoridad |
| 🛋️ **Modo fiesta** | Hasta 4 móviles en una misma pantalla, a pantalla partida. Cada uno escanea el QR, pone su nombre y elige su piloto |
| 📱 **Jugar en el móvil** | Controles táctiles en pantalla o teléfono como volante inalámbrico |
| 👥 **Perfil y amigos** | Cuenta opcional, amigos, seguidores, solicitudes y **chat**, todo en tiempo real |
| 📥 **Instalable** | Se añade a la pantalla de inicio y se abre como una app, sin barra del navegador |


---

## Cómo está hecho

```
apps/
  game/          el juego          React · Three.js · Vite
  controller/    el volante        la web que abre el móvil
  server/        el servidor       Express · Socket.IO
packages/
  shared/        circuitos, objetos, tipos comunes
  physics/       el motor del kart y de la carrera
```

Aquí abajo están las tres decisiones que explican la forma del código. El
recorrido largo —qué pieza puede importar qué, y por qué— está en
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Tres decisiones que explican el resto

**1 · La física es propia, no una librería.**
Se usa un paso fijo de 1/60 s y matemática determinista. El motivo es el
multijugador: el servidor y cada cliente simulan lo mismo y obtienen
*exactamente* el mismo resultado. Con un motor de física general eso no se
puede garantizar, y sin esa garantía la predicción del cliente se desincroniza
y los karts dan saltos.

**2 · Un circuito son 16 puntos.**
De esos 16 puntos sale todo por interpolación: la carretera, los bordes, las
metas, los puntos de control, el progreso de cada kart, dónde reaparece quien
se cae, la trazada que siguen los bots y el minimapa. Añadir un mundo nuevo es
escribir 16 coordenadas, no modelar una pista.

**3 · El cliente nunca dice dónde está.**
Manda lo que pulsa el jugador; el servidor decide dónde acaba cada kart. Si el
cliente mandara posiciones, cualquiera podría teletransportarse al final de la
carrera. Para que no se note el retardo, el cliente predice su propio kart y
corrige cuando llega la respuesta del servidor.


---

## Cómo está probado

Los 110 tests cubren lo que se rompe en silencio:

| Qué mide | Tests | Por qué ahí |
|---|---|---|
| Carrera y progreso | 23 | Vueltas, puntos de control y posiciones: un fallo aquí no se ve hasta que alguien gana sin merecerlo |
| Objetos y monedas | 20 | Reparto según la posición, escudos, trampas, que nadie lleve dos a la vez y que una carrera dé monedas de sobra para el garaje |
| Emparejado del móvil | 26 | Códigos, tokens de reconexión y límite de peticiones |
| Orientación del teléfono | 21 | Convertir los sensores en giro, con el móvil en cualquier postura |
| Calidad gráfica | 4 | Que los tres presets vayan de menos a más de verdad, y no solo de nombre |
| Unidades del viewport | 2 | Que nunca se le pasen píxeles de dispositivo a `setViewport`: en un monitor ese fallo no se ve, y en un móvil deja el juego injugable |
| Estadísticas | 5 | Que el palmarés salga del resultado oficial del servidor y no de la simulación del navegador, y que un invitado sin cuenta no rompa nada |
| Obstáculos | 4 | Que en los seis mundos siempre quede hueco para pasar y ninguno caiga sobre una caja de objeto |
| Habilidades | 5 | Que se disparen, que la recarga se respete y que usarlas no rompa el determinismo |

Esa tabla es la salida real de `npm test`: suma 110 y no hay ningún test
desactivado ni saltado.

Y lo que un test no alcanza —lo que se ve— **se mide en un navegador de
verdad**, no a ojo. De ahí salieron varios de los fallos corregidos:

- El HUD se comprueba a 390×844, 844×390, 360×640 y 1280×720 leyendo la
  posición real de cada caja. Así se vio que el volante táctil tapaba 110×70 px
  del minimapa y que el acelerador cubría 97 de los 130 px del velocímetro.
- Una regla CSS del móvil **llevaba sin aplicarse desde que se escribió**,
  porque la regla base estaba más abajo en el mismo archivo. En 5.000 líneas
  eso no se ve leyendo.
- El botón de elegir piloto caía en `y=520` con una ventana de 390 px de alto:
  fuera de la pantalla. Se podían recorrer los seis pilotos sin ver nunca cómo
  se elige uno.
- El peso inicial se midió contando lo que descarga el navegador hasta ver el
  menú: **2.632 KB**, de los cuales 1.723 eran el reproductor de YouTube de la
  música, bajado antes de que ningún navegador permita sonar audio. Hoy son
  **848 KB**.

---

## Dónde vive

| Pieza | Dónde | Por qué ahí |
|---|---|---|
| El juego y el volante | **[Firebase Hosting](https://candy-car-39eec.web.app)** | Abre al instante y con certificado de verdad, que es lo que hace que los sensores del móvil funcionen sin avisos |
| El servidor de carreras | **Render** (`candycar.onrender.com`) | Socket.IO necesita un proceso vivo |
| Cuentas, amigos, progreso | **Firebase** (Auth + Firestore) | Render gratis no guarda archivos entre despliegues |

> El plan gratuito de Render duerme el servicio tras 15 minutos sin uso y tarda
> cerca de un minuto en despertar. Por eso el juego **no** está ahí: si lo
> estuviera, quien abriera el enlace vería un minuto de pantalla en blanco.
> Separados, el juego abre siempre al instante y solo el multijugador espera.

### Publicar

No hay que hacer nada a mano: **al subir a `main`, se publica solo.** El robot
de GitHub comprueba tipos, pasa los 110 tests y compila; si algo falla, **no
publica nada** y se queda la versión anterior funcionando.

Hace falta un único secreto en GitHub (*Settings → Secrets and variables →
Actions*):

| Secreto | De dónde sale |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Firebase Console → ⚙️ → Cuentas de servicio → *Generar clave privada* |

Esa cuenta de servicio necesita además el rol **Firebase Rules Admin**
(`roles/firebaserules.admin`) en *Google Cloud Console → IAM*. Sin él, el juego
se publica igual pero el último paso —subir `firestore.rules`— falla con un
`403 The caller does not have permission` y el despliegue entero sale en rojo.


---

## Contraseñas y seguridad

**Aquí no hay contraseñas guardadas.** Las gestiona Firebase Authentication en
su propia infraestructura; este código nunca las ve y la base de datos solo
guarda perfiles, amistades, chats y progreso.

Las reglas de [`firestore.rules`](firestore.rules) se aplican en los servidores
de Google, no en el navegador. Da igual que alguien abra la consola y llame a
la base de datos a mano: si la regla dice que no, no pasa. Lo que protegen:

- Por defecto, **denegar todo**. Lo que no esté permitido, no pasa.
- **Solo los amigos pueden escribirse.** Esa condición vive en la regla, no en
  la pantalla, así que no se puede saltar llamando a la base de datos por fuera
  del juego.
- Para entrar en la lista de amigos de alguien **hace falta que esa persona te
  haya mandado solicitud antes**. Sin esa condición, cualquiera podría meterse
  en la lista de quien quisiera y ganarse el derecho a escribirle.
- Las estadísticas se escriben con **el resultado que manda el servidor** de
  la carrera que ha simulado él, no con lo que haya visto el navegador. Y aun
  así las reglas solo dejan que crezcan de una en una, y la mejor vuelta solo
  puede mejorar y nunca bajar de lo que permite la física.
- Un nombre de usuario, una vez cogido, **no se libera ni se reasigna**.
- Un mensaje enviado **no se edita ni se borra**.

> **Lo que falta por este lado:** la escritura la hace el navegador, así que
> quien quiera trampear puede llamar a la base de datos por su cuenta; lo que
> lo acota son las reglas, no el juego. Cerrarlo del todo pide que escriba el
> servidor, y para eso necesita credenciales de administrador de Firebase que
> hoy no tiene. Las carreras contra la IA no cuentan para el perfil público, y
> eso sí es a propósito: corren en el navegador, el servidor no las ha visto y
> no tiene forma de respaldarlas. Se quedan en el aparato, junto al monedero
> del garaje.

La clave de API de Firebase **es pública a propósito**: viaja dentro del
JavaScript que descarga cualquier jugador, así que esconderla no tendría
sentido. Lo que de verdad protege son las reglas de arriba.

Aun así no está guardada en el repositorio. El despliegue escribe el
`.env.production` pidiéndole a Firebase la configuración del proyecto
([`scripts/escribir-env-firebase.mjs`](scripts/escribir-env-firebase.mjs)),
porque los escáneres de secretos no distinguen una clave web de Firebase de una
de servidor: abrirían una alerta recomendando revocarla, y revocarla rompería
el juego.


---

## Jugar

Lo más rápido es abrir **[candy-car-39eec.web.app](https://candy-car-39eec.web.app)**.

Para desarrollar en tu equipo:

```bash
npm install
npm run dev
```

Y abres **http://localhost:5273**.

### Jugar con el móvil de volante

```bash
npm run movil
```

Sale un código QR en pantalla. Lo escaneas con el teléfono y el móvil se
convierte en volante: lo giras como si fuera el timón de verdad.

> **Por qué este comando y no `npm run dev`:** ni iPhone ni Android dejan que
> una web lea los sensores de movimiento si no está en `https`. `npm run movil`
> levanta el servidor con certificado para que funcione. La primera vez el móvil
> avisa de que el certificado no es de una autoridad conocida — es normal, lo
> firma tu propio PC. Le dices «continuar» y listo.

Si algo no funciona —el permiso de movimiento, el certificado, la red—, el
caso por caso está en [docs/PHONE_CONTROLLER.md](docs/PHONE_CONTROLLER.md).

### Jugar directamente en el celular

Abre el juego en el navegador del teléfono y empieza una carrera: los controles
táctiles aparecen solos. No hace falta emparejar nada ni escanear un QR.

Están repartidos por pulgares. **Izquierdo:** la franja **Volante**, y nada
más, para poder girar sin soltar. **Derecho:** **Gas**, **Derrape**, la
**habilidad** del piloto, **Freno** y **Objeto**. Arriba a la derecha, lejos de los dos, el botón de **pausa** y el
de **volver a la pista** (↺): ese teletransporta, así que está donde hay que ir
a buscarlo y no donde se roza en una curva.

Esto es distinto de usar el teléfono como volante inalámbrico de una carrera
que se juega en la computadora; para ese modo, sigue los pasos de arriba.

### Instalarlo como app

En el móvil, el menú tiene un botón **Instalar app**. En Android y en el
escritorio abre el diálogo del sistema; en iPhone hay que hacerlo desde
*Compartir → Añadir a inicio*, porque Safari no ofrece otra forma. Una vez
instalado se abre a pantalla completa, sin la barra del navegador.

Las reglas y los objetos se explican dentro del juego, en **Configuración →
Cómo se juega**.


---

## Configuración

Copia `apps/game/.env.example` a `apps/game/.env` y rellena lo que necesites.
**Todo es opcional:** sin configurar nada, el juego arranca, se corre contra la
IA, funciona el volante del móvil y se juega online. Solo se desactiva la parte
social, para que nadie necesite crear un proyecto propio de Firebase antes de
poder clonar el repositorio y programar.

Hay tres plantillas, una por pieza:

| Archivo | Qué configura |
|---|---|
| `apps/game/.env.example` | Las claves del proyecto de Firebase que usa el juego |
| `apps/controller/.env.example` | Las mismas, para el volante del móvil |
| `.env.example` (raíz) | El servidor de carreras: puerto, orígenes permitidos y minutos que vale un emparejamiento |

El único con truco es `PUBLIC_BASE_URL`, del servidor: es la dirección que va
*dentro* del código QR, así que no puede ser `localhost` —el teléfono no sabría
resolverlo—. Si lo dejas vacío, el servidor busca solo la IP de tu equipo en la
red local, que es lo que quieres en casa; se rellena a mano cuando esa IP no
vale, por ejemplo al pasar por un túnel `https`.


---

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Juego + servidor en modo desarrollo |
| `npm run movil` | Igual, pero con `https` para los sensores del teléfono |
| `npm test` | Los 110 tests |
| `npm run typecheck` | Comprobar tipos de los cinco proyectos (las 3 apps y los 2 paquetes) |
| `npm run build:clientes` | Compilar juego y volante |
| `npm run build:hosting` | Dejar todo listo en `dist-hosting/` |
| `npm start` | Arrancar solo el servidor (es lo que ejecuta Render) |
| `npm run deploy:hosting` | Publicar el juego a mano en Firebase Hosting |
| `npm run deploy:reglas` | Publicar solo las reglas e índices de Firestore |


---

## Qué falta

El juego está completo de jugar: seis mundos, cinco modos, multijugador
online, modo fiesta, habilidades, garaje y las cuentas con amigos y chat. Lo
que queda, dicho sin rodeos:

- **Más mundos y más pilotos.** No falta nada para añadirlos: un circuito son
  16 coordenadas. Es contenido, no código.

Y una regla que se respeta sin excepciones: **ningún botón del menú miente.**
Lo que todavía no existe aparece atenuado y dice cuándo llega, en lugar de
abrir una pantalla vacía.

El detalle, en [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

---

<div align="center">

**MIT** · Hecho con 🍭

</div>
