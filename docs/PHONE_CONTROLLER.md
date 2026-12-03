# El móvil como volante

Tu teléfono se convierte en un volante inalámbrico para jugar en el PC. No hay
que instalar ninguna aplicación: se escanea un QR y se abre una página web.

Funciona en **iPhone (Safari)** y en **Android (Chrome)**.

---

## Lo primero: por qué hace falta HTTPS

Esta es la parte que decide si el volante por movimiento funciona o no, así que
va primero y sin rodeos.

Los navegadores **solo entregan los datos del acelerómetro a páginas servidas
por https**. No es una preferencia del juego, es una regla del navegador:

- En **iPhone**, con `http://` el método `DeviceOrientationEvent.requestPermission()`
  ni siquiera existe, así que es imposible pedir el permiso.
- En **Android**, Chrome tampoco entrega eventos de orientación fuera de un
  contexto seguro.

Conclusión práctica:

| Cómo sirves el juego | Volante táctil | Volante por movimiento |
| --- | --- | --- |
| `http://10.0.0.x:5274` (modo desarrollo) | ✅ | ❌ |
| `https://10.0.0.x:8787` (`npm run movil`) | ✅ | ✅ |
| Túnel https público | ✅ | ✅ |

---

## Modo móvil: la forma recomendada

```bash
npm run movil
```

Eso hace tres cosas:

1. Compila el juego y el mando.
2. Genera un **certificado HTTPS propio** para la IP de tu red local
   (se guarda en `certs/`, y se regenera solo si cambias de WiFi).
3. Arranca **un único servidor** que sirve el juego, el mando y el WebSocket.

Verás algo así:

```
  CANDY CAR · servidor en https://localhost:8787
  HTTPS con certificado propio para 10.0.0.13
  Clientes servidos por este proceso: sí
  URL del mando: https://10.0.0.13:8787  (origen: red-local)
```

Después:

1. En el PC abre `https://localhost:8787` y acepta el aviso del certificado.
2. Ve a **Multijugador → Conectar teléfono**.
3. Escanea el QR con el móvil (o teclea el código de 6 dígitos).

### Por qué un solo servidor y no dos

Con un certificado propio, si la página estuviera en un origen y el WebSocket
en otro, el navegador **bloquearía la conexión sin avisar**: el usuario vería
el mando cargado pero muerto, sin ningún mensaje de error. Sirviendo todo desde
`https://IP:8787` solo hay un certificado que aceptar y el WebSocket va al
mismo origen, así que o funciona todo o falla de forma visible.

### El aviso de «conexión no privada»

Es normal y esperado: el certificado lo firma tu propio PC, no una autoridad
reconocida. La conexión está igualmente cifrada.

- **iPhone / Safari:** «Mostrar detalles» → «visitar este sitio web» → «Visitar».
- **Android / Chrome:** «Configuración avanzada» → «Acceder a … (no seguro)».

Solo hay que hacerlo una vez por dispositivo (y otra vez si cambias de WiFi,
porque entonces cambia la IP y se genera un certificado nuevo).

---

## Pasos en el teléfono

1. Se abre la web del volante con el código ya puesto.
2. Pulsa **«Activar volante por movimiento»**.
   - En iPhone aparecerá el diálogo de permiso de movimiento: acepta.
   - Este botón existe porque iOS **solo** acepta la petición de permiso si
     viene de un toque real del usuario; no se puede pedir automáticamente.
3. Escribe tu nombre y pulsa **Conectar**.
4. Sujeta el móvil **en horizontal, vertical frente a ti y con la pantalla hacia ti**, como un volante. No lo apoyes plano sobre una mesa.
5. Con el teléfono recto, pulsa **🎯 Centrar**. Inclina los bordes a izquierda y derecha para girar.

### Controles en pantalla

| Zona | Función |
| --- | --- |
| Izquierda arriba | FRENO |
| Izquierda abajo | DERRAPE |
| Derecha grande | GAS |
| Derecha abajo | NITRO y OBJETO |
| Centro | Volante (gira con el móvil, o se arrastra con el dedo) |
| Abajo | Centrar, Ajustes, Pausa, Salir |

Son botones multitáctiles de verdad: puedes acelerar y derrapar a la vez.

### Ajustes del volante

- **Sensibilidad** — cuánto gira el kart por grado de inclinación.
- **Giro máximo** — grados que equivalen a volante a tope (45° por defecto).
- **Zona muerta** — holgura en el centro para que no tiemble (3° por defecto).
- **Suavizado** — filtra el ruido del sensor; más suave responde más tarde.
- **Invertir el giro**.
- **Acelerador automático** — para no tener que mantener el dedo en GAS.

---

## Cómo se mide el giro

El navegador da tres ángulos (`alpha`, `beta`, `gamma`). Usarlos directamente
es una trampa conocida: tienen discontinuidades y el volante pega saltos de
180°. Lo que hace CANDY CAR es:

1. Convertir los tres ángulos a un **cuaternión**, que no tiene esos saltos.
2. Calcular **hacia dónde cae la gravedad** vista desde el teléfono.
3. Medir el ángulo de ese vector **alrededor de la pantalla**.

Ese tercer paso es la clave: puedes sujetar el móvil más alto o más bajo y el
volante no se mueve; solo responde a girarlo, que es justo lo que quieres.

Consecuencia física inevitable: **con el móvil plano sobre la mesa no hay
señal**, porque la gravedad cae perpendicular a la pantalla y un acelerómetro
no puede medir giros alrededor de la vertical. Por eso el mando insiste en
ponerlo en horizontal.

Hay tests que lo comprueban (`packages/shared/test/orientation.test.ts`),
incluido uno que verifica que sujetar el teléfono del revés (apaisado derecho
en lugar de izquierdo) conduce igual y no al contrario.

---

## Si no hay sensores

El mando lo detecta y lo dice en pantalla, con el motivo concreto: sin https,
permiso denegado, dispositivo sin sensores o sensores que no responden. En
todos esos casos ofrece el **volante táctil**: se arrastra con el dedo y vuelve
solo al centro al soltar. El resto de botones funciona igual.

---

## Seguridad

| Medida | Para qué |
| --- | --- |
| Código de 6 dígitos que caduca a los 10 minutos | Que no se adivine por fuerza bruta |
| Máximo 6 intentos fallidos por conexión | Frenar el que lo intente igualmente |
| Un mando ↔ un hueco, con token largo | Que tu móvil no pueda conducir otro kart |
| Límite de 60 entradas por segundo | Que nadie inunde el servidor ni acelere de más |
| Todo lo que llega se recorta y se valida | No fiarse nunca de los números del cliente |
| Mensajes limitados a 16 KB | Que no se pueda agotar la memoria |

Está cubierto por tests en `apps/server/test/pairing.test.ts`.

---

## Qué pasa si se corta la conexión

- Si el móvil se desconecta, el PC **suelta el acelerador de inmediato** y el
  teclado vuelve a tomar el mando. El kart no se queda acelerando solo.
- Si pasa medio segundo sin recibir nada, la entrada se considera rancia y se
  neutraliza, aunque el socket siga técnicamente abierto.
- El móvil reconecta solo y recupera su hueco con el token guardado, sin
  volver a escanear.
- Si el móvil se va a segundo plano (llamada entrante, cambio de app), suelta
  todos los botones. Es a propósito.

---

## Alternativa: túnel HTTPS público

Si quieres jugar con alguien que no está en tu WiFi, o prefieres un certificado
de verdad sin avisos:

```bash
cloudflared tunnel --url http://localhost:8787
```

Copia la URL `https://....trycloudflare.com` que imprima y ponla en
`PUBLIC_BASE_URL` dentro de `.env`. El QR pasará a usarla.

---

## ¿Y Bluetooth?

No es posible, y conviene saber por qué: **Safari no implementa Web Bluetooth**,
y en iOS todos los navegadores usan el motor de Safari por dentro. Es decir,
por Bluetooth un iPhone nunca podría conectarse, da igual el navegador.

El emparejamiento por WiFi con QR hace exactamente lo mismo, funciona en iPhone
y Android por igual, no necesita emparejar nada en los ajustes del sistema y no
obliga a instalar ninguna app.
