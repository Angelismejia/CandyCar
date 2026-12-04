<div align="center">

# 🍬 CANDY CAR

**Juego de karts arcade en 3D para navegador.**
Seis pilotos, seis mundos de dulces, derrapes con mini-turbo, planeador
y tu teléfono como volante inalámbrico.

[![CI](https://github.com/Angelismejia/CandyCar-/actions/workflows/ci.yml/badge.svg)](https://github.com/Angelismejia/CandyCar-/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-93%20✓-brightgreen)
![TypeScript](https://img.shields.io/badge/TypeScript-estricto-3178c6)
![Licencia](https://img.shields.io/badge/licencia-MIT-blue)

### [▶ JUGAR AHORA](https://candy-car-39eec.web.app)

**https://candy-car-39eec.web.app**

Funciona en el navegador, sin instalar nada. También en el móvil.

</div>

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

### Jugar directamente en el celular

Abre el juego en el navegador del teléfono y empieza una carrera: los controles
táctiles aparecen automáticamente. No hace falta emparejar el móvil ni escanear
un QR. Desliza el dedo por **Volante** para girar; mantén **Gas** o **Freno**
para acelerar o frenar. También puedes mantener **Derrape**, **Objeto** o
**Rescate**. El botón de pausa está arriba a la derecha.

Esto es distinto de usar el teléfono como volante inalámbrico de una carrera
que se juega en la computadora; para ese modo, sigue los pasos de arriba.

---

## Qué tiene

| | |
|---|---|
| 🏁 **6 mundos** | Reino de Caramelo · Paraíso Caribeño · Ciudad Neón · Montañas de Helado · Volcán de Chocolate · Ruta Galaxia |
| 🏎️ **6 pilotos** | Cada uno con su kart y su manejo |
| 💨 **Derrape con carga** | Aguanta el derrape y suelta para el mini-turbo |
| ✈️ **Planeador** | Rampas que te lanzan y planeas hasta caer |
| 🎁 **7 objetos** | Repartidos según tu posición: quien va último recibe ataque, quien va primero defensa |
| 🤖 **Rivales con IA** | Siguen la trazada, derrapan y usan objetos |
| 🌐 **Multijugador** | Salas con código de 5 letras, servidor con autoridad |
| 📱 **Jugar en el móvil** | Controles táctiles en pantalla o teléfono como volante inalámbrico |
| 👥 **Perfil y amigos** | Login opcional, seguidores, solicitudes y chat |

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
de GitHub comprueba tipos, pasa los 93 tests y compila; si algo falla, **no
publica nada** y se queda la versión anterior funcionando.

Hace falta un único secreto en GitHub (*Settings → Secrets and variables →
Actions*):

| Secreto | De dónde sale |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Firebase Console → ⚙️ → Cuentas de servicio → *Generar clave privada* |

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
- Las estadísticas **solo crecen, y de una en una**: impide abrir la consola y
  ponerse 9999 victorias.
- Un nombre de usuario, una vez cogido, **no se libera ni se reasigna**.
- Un mensaje enviado **no se edita ni se borra**.

> **Lo que estas reglas no resuelven:** alguien decidido podría escribir un
> script que sume victorias de una en una. Frenan lo fácil, no lo empeñado. La
> solución completa es que las estadísticas las escriba el servidor, y está
> apuntada como pendiente.

La clave de API que aparece en `.env.production` **es pública a propósito**: va
dentro del JavaScript que descarga cualquier jugador, así que esconderla no
tendría sentido. Lo que de verdad protege son las reglas de arriba.

---

## Configuración

Copia `apps/game/.env.example` a `apps/game/.env` y rellena lo que necesites.
**Todo es opcional:** sin configurar nada, el juego arranca, se corre contra la
IA, funciona el volante del móvil y se juega online. Solo se desactiva la parte
social, para que nadie necesite crear un proyecto propio de Firebase antes de
poder clonar el repositorio y programar.

---

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Juego + servidor en modo desarrollo |
| `npm run movil` | Igual, pero con `https` para los sensores del teléfono |
| `npm test` | Los 93 tests |
| `npm run typecheck` | Comprobar tipos de las tres aplicaciones |
| `npm run build:clientes` | Compilar juego y volante |
| `npm run build:hosting` | Dejar todo listo en `dist-hosting/` |
| `npm start` | Arrancar solo el servidor (es lo que ejecuta Render) |

---

## Estado

Hitos 1, 2 y 3 terminados: se corre en los seis mundos contra la IA, el móvil
funciona como volante y el multijugador online está en pie. Quedan el hito 4
(campeonato, contrarreloj, garaje, habilidades por piloto) y el hito 5
(pantalla partida, audio, calidad gráfica).

El detalle, en [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

Ningún botón del menú miente: lo que todavía no existe aparece atenuado con la
etiqueta del hito en el que llega.

---

<div align="center">

**MIT** · Hecho con 🍭

</div>
