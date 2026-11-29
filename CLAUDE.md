# BudSound — Proyecto APT / Capstone (Duoc UC)

Este archivo le da contexto a Claude Code cada vez que trabaje en este repo.
Está escrito para que cualquiera del equipo (Danahe, Gabriel, Benjamín) pueda
abrir Claude Code acá y que entienda el proyecto sin tener que re-explicarlo.

## Qué es BudSound

App móvil que digitaliza la interacción entre el público y un DJ en eventos
en vivo (discotecas, bares, eventos masivos). Hoy el público interrumpe
físicamente al DJ para pedir canciones; BudSound reemplaza eso por un canal
digital y ordenado:

1. El DJ crea un evento y genera un código QR.
2. El asistente escanea el QR, busca una canción y envía la solicitud,
   opcionalmente con un monto como incentivo económico.
3. El DJ recibe la solicitud en tiempo real (cola tipo tickets) y decide si
   la acepta o la rechaza. Mantiene el control artístico del set en todo
   momento.

**Es UNA sola aplicación, no dos apps separadas.** Al iniciar sesión la
persona elige/tiene un rol: `PARTICIPANTE` o `DJ`, y la interfaz cambia según
el rol. Ojo con esto en el copy y en la arquitectura — nunca modelar como si
fueran dos productos distintos.

## Equipo y roles

- **Gabriel Sepúlveda** — Product Owner. UI/UX y frontend del DJ.
- **Danahe González** — Scrum Master. Backend, base de datos e integraciones.
- **Benjamín Valenzuela** — Equipo de desarrollo. Pagos y frontend del
  Participante.
- Los tres colaboran en conjunto en pagos y frontend del Participante según
  el plan de trabajo.

## Contexto académico (por qué importa para cómo se construye esto)

Este es el Proyecto APT (Capstone) de la carrera en Duoc UC, evaluado en 3
fases a lo largo de 18 semanas. La Fase 1 (definición del proyecto) ya se
presentó y fue aprobada con estos elementos ya fijos — **no se deben
recontradecir** en el código ni en la documentación que se genere:

- Metodología Scrum, 7 sprints (Sprint 0 al 6), mapeados a fechas reales del
  calendario del ramo.
- El equipo ya identificó y resolvió un riesgo legal antes de programar (ver
  sección "Decisión legal" abajo) — es parte de lo que se evalúa y de lo que
  el equipo debe poder explicar en la defensa.
- Se espera que cada integrante pueda explicar las decisiones técnicas de su
  parte del código, no solo que "funcione".

## Decisión legal / de modelo de negocio (importante, no revertir)

Cobrar por la reproducción de una canción específica entra en conflicto con
los Términos de Servicio de Spotify y YouTube. Por eso:

- El cobro **nunca** se modela como "prioridad de solicitud" ni como algo
  que garantice que la canción se toque. Se modela como una **propina /
  incentivo económico al DJ**, que él evalúa libremente si acepta.
- La búsqueda de canciones usa **iTunes Search API** solo para metadatos
  (título, artista, portada) — nunca para streaming/reproducción. La
  reproducción real sigue siendo desde el equipo del DJ, fuera de la app.
- Esto incluye el preview de 30 s que expone iTunes: **la app nunca lo
  reproduce**, ni en la búsqueda del Participante ni en ninguna otra
  pantalla. Antes existía un reproductor de previews en una pestaña
  "Descubrir" (antes de que existiera el flujo real de eventos) y se
  eliminó por completo (`PreviewPlayer`, `TrackTile`, `ItunesService`,
  `audioplayers`) precisamente por esta regla.

## Stack técnico

- **Frontend:** Flutter — una sola base de código para las vistas de
  Participante y DJ. Vive en `budsound_app/`.
- **Backend:** Node.js + Express, sin ORM (SQL parametrizado con `pg`). Vive
  en `budsound_backend/`.
- **Base de datos:** PostgreSQL (modelo relacional: usuarios, eventos,
  solicitudes, transacciones).
- **Tiempo real:** Socket.io, para la cola de solicitudes en vivo. Una sala
  por evento (`event:<id>`).
- **Pagos:** MercadoPago (Payments API directa, con Card Payment Brick en
  el frontend — no Checkout Pro, porque Checkout Pro no expone captura
  diferida). **Cambiaron desde Transbank Webpay** — cualquier código, doc
  o mockup viejo que mencione Transbank está desactualizado, ya no aplica.
  - Ya tienen credenciales de sandbox (cuenta de prueba única, Chile) en el
    `.env` local de quien las generó — no están en el repo
    (`.env` está en `.gitignore`). Cada integrante que no tenga las suyas
    propias en su `.env` local sigue viendo el flujo simulado (abajo).
  - `MERCADOPAGO_ACCESS_TOKEN` / `MERCADOPAGO_PUBLIC_KEY` en `.env`
    (`.env.example` trae placeholders). Mientras digan `PLACEHOLDER`,
    `POST /api/requests/:id/payment/simulate-approval` simula la
    aprobación para poder demostrar el flujo sin credenciales reales.
- **API musical:** iTunes Search API (gratuita, sin key), consumida solo
  desde el backend (`GET /api/songs/search`).
- **Login con Google:** implementado y configurado (`POST /auth/google`
  en el backend, `GoogleSignIn` + selector de rol en `LoginScreen`) — ver
  sección "Login con Google" más abajo para el detalle de las
  credenciales. Antes de cada `flutter build apk`/`flutter run` hay que
  pasar `--dart-define=GOOGLE_SERVER_CLIENT_ID=...`, o el botón muestra un
  aviso en vez de intentar un flujo roto. Además, `_googleSignIn.signOut()`
  se llama antes de cada `signIn()` (`auth_service.dart`) para que el
  selector de cuenta nativo siempre aparezca, en vez de reusar en
  silencio la última cuenta de Google con sesión en el dispositivo.
- **Hosting:** Railway (backend + PostgreSQL), desplegado en
  `budsound-production.up.railway.app` — ver `RAILWAY_DEPLOY.md`.
- **QR:** `qr_flutter` para generarlo (DJ), `mobile_scanner` para leerlo
  (Participante), con botón de linterna para lugares con poca luz —
  actualizado a `^7.4.2` (el pin viejo en `^4.0.1` llevaba más de 2 años
  de atraso y causaba pantalla negra al escanear en varios celulares;
  ver DECISIONES_TECNICAS.md).

## Arquitectura — regla clave

Ninguna vista (Participante o DJ) accede directamente a la base de datos ni
a APIs externas (MercadoPago, iTunes). **Todo pasa por el backend**, que es
quien valida, autentica y orquesta esas integraciones.

## Navegación de la app

Tres pestañas después de iniciar sesión (`ShellScreen`), iguales para ambos
roles en estructura pero con contenido distinto:

- **Inicio** (`InicioScreen`) — panel de estado rápido, no un catálogo de
  canciones. DJ: acceso directo a su evento activo (o aviso de que no ha
  creado ninguno). Participante: acceso directo al evento que ya escaneó
  (o aviso de que no ha escaneado ningún QR todavía). El código del último
  evento del Participante se guarda localmente en el dispositivo
  (`SessionService.ultimoEventoCode`) y se revalida contra el backend cada
  vez que se abre esta pestaña — si el evento ya cerró, se limpia solo.
- **En vivo** (`LiveScreen`) — donde pasa la acción real: el DJ crea
  eventos y gestiona la cola (`DjEventsScreen` → `DjQueueScreen`); el
  Participante escanea el QR o ingresa el código a mano
  (`ParticipantJoinScreen` → `ParticipantEventScreen`).
- **Perfil** (`ProfileScreen`) — datos de sesión y cerrar sesión.

## Accesibilidad

- **Modo daltónico** (toggle en Perfil, `ColorblindModeService`): reemplaza
  el verde lima y el rojo de la app (`AppColors.limeGreen`/`limeDark`/
  `danger`) por azul/naranja — para protanopia/deuteranopia (daltonismo
  rojo-verde, el más común con diferencia) esos dos son justo los colores
  más difíciles de distinguir, mientras que el eje azul-amarillo se
  conserva casi intacto. Se guarda en el dispositivo (`SharedPreferences`)
  y aplica a toda la app al toque, sin reiniciar — ver
  DECISIONES_TECNICAS.md para el porqué del diseño (getters en vez de
  colores `const`, y por qué `ShellScreen` necesita su propio
  `ListenableBuilder`).

## Alcance del MVP

**Incluye:** registro/login con rol, creación de evento con QR (DJ) e
ingreso a evento vía QR (Participante), búsqueda de canciones (iTunes Search
API), solicitud de canción con propina obligatoria ($500–$20.000 CLP, en
múltiplos de $50), cola de
solicitudes en tiempo real para el DJ con aceptar/rechazar, cobro
condicionado (solo se cobra si el DJ acepta), cierre de evento con
recaudación total y analítica básica.

**Explícitamente fuera de alcance:** reproducción de audio dentro de la app,
perfil público del DJ, ofrecer el servicio a locales/discotecas como
cliente, pago por transferencia bancaria.

## Modelo de negocio

Gratis para el DJ. BudSound cobra una comisión de 18% sobre lo recaudado
en cada evento, aplicada automáticamente en cada transacción aceptada
(subida desde 10% el 2026-11-29, decisión del equipo — antes había subido
de 8% a 10% el 2026-11-14). Configurable vía `BUDSOUND_COMMISSION_RATE`
en el backend.

## Riesgos nuevos y mitigaciones (post Fase 1)

Detectados después de la Fase 1, en la sesión de análisis "Nuevos Riesgos".
Igual que con el riesgo legal de Spotify/YouTube, esto se documenta acá
porque el equipo debe poder explicarlo en la defensa, no solo que el código
"funcione". Actualizar esta sección si cambia alguna mitigación.

### 1. Autorización de pago vs. captura (vigencia de 7 días)

Con MercadoPago el pago no se cobra al momento de crear la solicitud: se
autoriza/retiene, y se **captura** después si el DJ acepta, o se **cancela**
si rechaza. La autorización expira sola a los **7 días**. Si una solicitud
queda "colgada" sin respuesta del DJ, hay que capturar o cancelar antes de
ese plazo o el dinero queda en un limbo.

- **Mitigación:** un job (cron) que revise solicitudes pendientes y las
  cancele automáticamente si el evento ya cerró o pasaron varias horas sin
  respuesta del DJ. Nunca depender de que alguien cancele a mano.
- **Captura parcial** (cobrar menos del monto retenido) solo funciona con
  Visa, Mastercard, Amex y Cabal — para el MVP, capturar el monto completo
  o cancelar, sin montos parciales.
- **Estado actual del código:** implementado contra la API real de
  MercadoPago (cuenta de prueba única, sin split de pagos todavía — ver
  Opción A más abajo). `mercadopago.service.js` expone `autorizarPago`
  (captura diferida, `capture: false`), `capturarPago` y `cancelarPago`,
  todo vía `fetch` directo a `/v1/payments` (sin SDK). El participante
  tokeniza la tarjeta en un WebView (`budsound_app/lib/screens/
  mp_checkout_screen.dart`) que carga una página servida por el propio
  backend (`POST /pay/checkout`, `checkout.controller.js`) con el Card
  Payment Brick de MercadoPago.js — el número de tarjeta nunca toca el
  backend de BudSound. Esa página es quien llama a
  `POST /events/:id/requests` con el token ya generado, que autoriza el
  pago y recién ahí crea la solicitud (si MercadoPago rechaza la tarjeta,
  la solicitud no llega a existir). El DJ acepta -> se captura
  (`request.controller.js`); rechaza o el cron la cancela por colgada ->
  se libera. El flujo `simulate-approval` sigue vivo como fallback solo
  para integrantes del equipo que no tengan sus propias credenciales
  reales en su `.env` local (`mercadopagoService.credencialesListas()`
  decide cuál camino tomar).
- **Split de pagos real (Opción A, OAuth marketplace por DJ):**
  implementado y configurado en producción — ver riesgo "¿A quién le
  llega la plata primero?" más abajo y la sección "Split de pagos por DJ".
- **Probar el pago con tarjetas de prueba (2026-11-13):** después de
  meses de "Unauthorized use of live credentials"/"Invalid users
  involved" con la cuenta de prueba del proyecto, se encontró la causa
  real — ver DECISIONES_TECNICAS.md, decisión 43. Para que el flujo
  funcione en sandbox: (1) usar las credenciales `TEST-...` de la
  aplicación **BudSound-Sandbox** (no las de la app "BudSound" vieja,
  que están rotas — devuelven `live_mode: true` pese a mostrarse como
  "de prueba"), y (2) el Participante de prueba debe registrarse con un
  correo cualquiera normal, nunca con una "Cuenta de prueba" de
  MercadoPago (`test_user_...@testuser.com`) ni con un dominio inventado
  tipo `.local`.

### 2. Congestión de red y desconexión en el evento

El problema no es la app en sí, sino que cientos de celulares se conectan a
la misma WiFi/red móvil del lugar al mismo tiempo — algo que no se nota
probando en la casa con dos celulares.

- **Mitigación:** reconexión automática de Socket.io (ya configurada en
  `budsound_app/lib/services/event_socket.dart`) más un indicador visual de
  "sin conexión" en las pantallas de evento. Además, si el Participante
  envía una solicitud justo durante un corte, se guarda localmente
  (`PendingRequestsStore`, `SharedPreferences`) y se reintenta sola apenas
  el socket reporta reconexión — no depende de que la persona se dé cuenta
  y la reenvíe a mano. Solo se encola cuando falla la conexión; si el
  backend responde con un rechazo real (`ApiException`, ej. monto fuera de
  rango) no se reintenta, porque no es un problema de red.
- **Antes de la presentación final:** probar con varios dispositivos
  conectados a la vez a la misma red, no solo dos celulares.

### 3. Escaneo de QR con poca luz

Discotecas y lugares con luces en movimiento pueden hacer fallar el
escaneo de la cámara.

- **Mitigaciones:** ingreso manual del código como respaldo (ya existe en
  `ParticipantJoinScreen`); botón de linterna en la pantalla de escaneo;
  recomendar al DJ mostrar el QR en una superficie fija bien iluminada, no
  solo desde el celular en la mano.
- Probar el escaneo en condiciones reales (poca luz, luces en movimiento)
  antes de asumir que funciona igual que en un ambiente iluminado.

### 4. Conectividad de red del lugar del evento

Fuera del control de la app: el lugar puede no tener WiFi o tener mala
señal móvil.

- **Mitigación:** mismo mecanismo de reconexión + cola local del riesgo
  #2, más recomendar al organizador confirmar la conectividad del lugar
  antes de usar BudSound ahí.

### 5. El participante pide devolución del dinero

Una vez que el DJ acepta la solicitud, **no hay devolución** — es como
pedirle a un músico callejero que devuelva la moneda porque no le gustó la
canción.

- **Mitigación:** Términos y Condiciones explícitos que el participante
  acepta (checkbox) antes de pagar, no solo una política verbal. El
  checkbox vive en `ParticipantEventScreen._elegirMonto` y solo es
  obligatorio cuando hay propina (`montoClp > 0`).

### 6. Contracargo (chargeback) — el riesgo más serio

No depende de que BudSound diga que sí o que no: si el participante le dice
a su banco "no reconozco este cargo", MercadoPago abre una disputa y el
monto queda congelado en la cuenta que recibió la plata hasta que se
resuelve. Si el banco falla a favor del cliente, se descuenta y devuelve
aunque el evento ya haya terminado.

- **Mitigación para el MVP:** un registro con timestamp de cada paso —
  solicitud creada, DJ acepta, DJ marca la canción como **reproducida** —
  como evidencia interna para disputar un contracargo vía la API de
  MercadoPago. "Toqué la canción" es mucho más difícil de probar que "envié
  un paquete con seguimiento"; este registro es la única evidencia real
  disponible.
  - Implementado: columna `reproducida_at` en `song_requests`, endpoint
    `PATCH /api/requests/:id/played` (solo DJ, solo sobre solicitudes
    `ACEPTADA`), botón "Marcar como reproducida" en `DjQueueScreen`.
- El tope de $500–$20.000 CLP por solicitud también ayuda: limita cuánto se
  puede perder por cada caso individual si un contracargo se resuelve en
  contra.

### 7. ¿A quién le llega la plata primero? (decisión de arquitectura)

Dos opciones, con el mismo tipo de decisión que el riesgo legal de
Spotify/YouTube — hay que poder explicarla en la defensa:

- **Opción A — Split de pagos (elegida):** el DJ recibe su parte
  automático vía split de pagos de MercadoPago (cuenta propia del DJ),
  menos la comisión de BudSound. Más simple de implementar. El DJ asume el
  riesgo de contracargo en su propia cuenta (su saldo se puede congelar o
  quedar en negativo).
- **Opción B — BudSound concentra el dinero (descartada):** el riesgo lo
  asumiría la plataforma, pero convierte a BudSound en un intermediario de
  pagos con responsabilidad regulatoria que no calza con el alcance de un
  proyecto de título.
- **Por qué A:** mismo argumento que con el riesgo legal — mantener a
  BudSound fuera de la cadena de custodia del dinero tanto como sea
  posible.
- **Estado actual del código: implementado.** Cada DJ conecta su propia
  cuenta desde Perfil → "Cobros" → "Conectar MercadoPago" (OAuth, login en
  el navegador del sistema — nunca un WebView propio, ver
  `mercadopago-oauth.service.js` y DECISIONES_TECNICAS.md). Con la cuenta
  conectada, la propina se autoriza directo en la cuenta del DJ con
  `application_fee` = la comisión de BudSound; sin conectar, sigue
  cobrándose en la cuenta central (comportamiento sin split, como antes) —
  mismo patrón resiliente que MercadoPago/Google/SMTP: una capa que se
  activa sola cuando hay credenciales. Ver "Split de pagos por DJ — setup
  pendiente" más abajo.

### 8. Revisión de seguridad del backend/app (2026-10)

Auditoría manual de auth, pagos, sockets y SQL. Dos hallazgos de
prioridad alta ya corregidos; el resto queda anotado para una próxima
pasada (ver detalle y justificación de cada uno en DECISIONES_TECNICAS.md,
entradas 16-19):

- **Corregido — sockets sin autenticación obligatoria:** un socket podía
  conectarse sin JWT y unirse a la sala de cualquier evento (`event:join`)
  sin verificar nada. Ahora el handshake exige un token válido y
  `event:join` confirma que el evento existe (y que el DJ sea dueño antes
  de dejarlo entrar) — ver `sockets/index.js`.
- **Corregido — registro sin verificar el correo:** cualquiera podía
  crear una cuenta con el email de otra persona. Ahora, si hay SMTP
  configurado, el registro manda un correo con un link de un solo click
  que confirma la cuenta (`GET /api/auth/verify-email`) y el login la
  rechaza hasta que se confirme — ver `email.service.js` y "Login con
  Google" abajo (mismo patrón: sin credenciales SMTP, esta capa queda
  apagada y la app funciona como antes).
- **Corregido — JWT completo expuesto en el WebView de pago:** el
  Participante ahora pide un token de checkout de 15 minutos, válido solo
  para crear la solicitud de ESE evento (`POST
  /events/:eventId/checkout-token`) — el resto de la API lo rechaza de
  entrada aunque la firma sea válida. Ver `requireAuthOrCheckoutScope` en
  `auth.middleware.js` y `emitirTokenCheckout` en `request.controller.js`.
- **Corregido — WebView de pago sin restricción de navegación:**
  `mp_checkout_screen.dart` ahora tiene una lista blanca de dominios
  (`onNavigationRequest`) — solo deja navegar al propio backend y a
  dominios de MercadoPago; cualquier otra navegación se cancela.
- **Corregido — `paymentId` del webhook sin validar:** `payment.controller.js`
  exige que sea numérico antes de usarlo para armar la URL que se llama en
  la API de MercadoPago.
- **Corregido — JWT sin cifrar en el celular:** el token de sesión pasó de
  `SharedPreferences` (texto plano) a `flutter_secure_storage` (Keystore en
  Android, Keychain en iOS/macOS) — ver `session_service.dart`. El resto de
  los datos de sesión (nombre, email, rol) siguen en SharedPreferences, no
  son tan sensibles.
- **Corregido — errores 500 con mensaje interno crudo:** `error.middleware.js`
  ahora responde un mensaje genérico en los 500 (y lo loguea completo solo
  en el servidor); los errores controlados (400/401/403/404/409) siguen
  mostrando su mensaje normal, pensado para mostrarse. (Ojo al tocar este
  archivo: debe distinguir por `instanceof ApiError`, no por el número de
  status — un `ApiError(503, ...)` también es intencional y su mensaje es
  seguro de mostrar, aunque 503 sea "quinientos".)

## Split de pagos por DJ

Configurado y funcionando en producción (`MERCADOPAGO_CLIENT_ID` /
`MERCADOPAGO_CLIENT_SECRET` en Railway, pestaña **OAuth** de las
credenciales de la aplicación en el panel de MercadoPago — distintas del
Access Token/Public Key que se usa para cobrar en la cuenta central).

Cualquier DJ puede ir a **Perfil → Cobros → Conectar MercadoPago**, lo
que abre el login de MercadoPago en el navegador del celular (nunca
dentro de la app). Al autorizar, MercadoPago lo manda de vuelta a
`$PUBLIC_URL/api/dj/mercadopago/callback`.

**Ojo con esto si se mueve a otro dominio (ej. otro despliegue de
Railway):** la URL de redirección tiene que estar registrada
exactamente — carácter por carácter — en el panel de MercadoPago
(**Configuración de la aplicación → Configuración avanzada → "Agrega la
URL de redireccionamiento"**), para la app de OAuth específica (no la de
Access Token/Public Key). Si no coincide, MercadoPago devuelve
`"Invalid request parameters"` al intentar conectar — no es un error de
nuestro código, es un paso de configuración manual en su panel que hay
que repetir si cambia el dominio. También verificar que la variable
`PUBLIC_URL` en Railway sea la URL limpia (sin el nombre de la variable
pegado adentro por error de copy-paste — ya pasó una vez).

## Tarjetas guardadas (MercadoPago)

Implementado (2026-11-24, ver DECISIONES_TECNICAS.md #45): la primera vez
que un Participante paga una propina con una tarjeta nueva, queda guardada
en MercadoPago (`mp_customer_id` en `users`) — la próxima propina, en
cualquier evento de cualquier DJ, solo pide el CVV, no el formulario
completo de nuevo. Un solo `mp_customer_id` por Participante alcanza para
pagarle a cualquier DJ, porque el tokenizado de la tarjeta siempre pasa por
la cuenta CENTRAL de BudSound (nunca por la del DJ conectado, aunque el
cobro en sí sí se autorice ahí vía `application_fee` — ver "Split de pagos
por DJ" arriba).

**Ojo:** el Card Payment Brick (el que pide una tarjeta nueva) **no
soporta tarjetas guardadas** — eso es exclusivo del Payment Brick, un tipo
de Brick distinto que BudSound no usa (ver DECISIONES_TECNICAS.md #45 para
el detalle completo, fue la causa de un bug real). Por eso, pagar con una
tarjeta guardada usa un mecanismo separado (`mp.fields`, no `mp.bricks`):
`checkout.controller.js` muestra su propio formulario de "elegir tarjeta +
CVV" cuando el Customer tiene tarjetas guardadas, con un botón "Usar otra
tarjeta" que cae al Brick normal. `mercadopago.service.js#autorizarPago`
acepta un `customerId` opcional para armar el `payer` distinto que exige
la API de MercadoPago en ese camino (`{ type: 'customer', id }` en vez de
`{ email }`).

Perfil → "Tarjetas guardadas" (solo Participante) para ver/borrar. Sin
`MERCADOPAGO_ACCESS_TOKEN` real configurado, esta capa queda inerte (mismo
patrón resiliente que el resto de las integraciones opcionales).

## Verificación de correo al registrarse

Implementado vía la API HTTP de Brevo (no SMTP directo — Railway bloquea
los puertos SMTP salientes, ver retrospectiva Sprint 5 → Sprint 6).
Mientras no haya `BREVO_API_KEY` en el entorno, el registro no exige
verificar el correo (se crea la cuenta y queda logueada de una) — mismo
patrón resiliente que el resto de las integraciones.

**Estado actual (temporal):** `BREVO_API_KEY` está apagada a propósito en
Railway mientras se prueba el flujo de pago real de MercadoPago con
cuentas de prueba (que no pueden recibir correos reales de verificación).
Reactivarla antes de la entrega/presentación final: Railway → servicio
BudSound → Variables → volver a poner el valor de `BREVO_API_KEY` →
Deploy.

Para configurarla desde cero: `BREVO_API_KEY`, `EMAIL_SENDER`,
`EMAIL_SENDER_NAME` en las variables del backend — `PUBLIC_URL` (la
misma que usa el split de pagos por DJ) arma el link del correo de
verificación, así que tiene que apuntar al dominio real desde donde se
pruebe. Con eso puesto, `POST /auth/register` deja de devolver `token`
de inmediato: devuelve `{ requiereVerificacion: true, email }` y la
persona debe tocar el link del correo antes de poder iniciar sesión.

## Login con Google

Ya configurado y funcionando en producción. El proyecto en
[Google Cloud Console](https://console.cloud.google.com/) y las
credenciales OAuth ya existen — esta sección queda como referencia de
cómo se armó, útil si alguien del equipo necesita agregar su propio
keystore de debug para probar en una máquina nueva:

1. Crear un proyecto nuevo (o usar uno existente) en Google Cloud Console.
2. **Pantalla de consentimiento OAuth:** configurarla en modo "Externo",
   agregar el scope `email` (ya viene por defecto) y, mientras esté en
   modo prueba ("Testing"), agregar como "test user" el correo de Google
   con el que se vaya a probar el login — si no, Google rechaza el login
   para cualquier cuenta que no esté en esa lista.
3. **Credencial OAuth tipo "Android":** nombre de paquete
   `com.example.budsound` (el `applicationId` actual en
   `android/app/build.gradle.kts` — sigue siendo el default de la plantilla
   de Flutter, nadie lo ha cambiado todavía) y el SHA-1 del keystore de
   debug de cada máquina donde se vaya a probar. En esta máquina es:
   `2D:A1:4B:3B:0D:7D:EB:BB:30:C0:1C:5A:F9:EE:A6:AB:BD:90:AC:BF` (se saca
   con `keytool -list -v -keystore %USERPROFILE%\.android\debug.keystore
   -alias androiddebugkey -storepass android -keypass android` — cada
   integrante del equipo tiene su propio keystore de debug, así que cada
   uno debe agregar el suyo como credencial Android separada, o nadie más
   que esta máquina va a poder probar el login con Google).
4. **Credencial OAuth tipo "Web":** esta es la que realmente se usa en
   ambos lados — ni el backend ni la app leen la credencial "Android"
   directamente, solo necesitan existir para que Google permita el flujo
   nativo en el celular. El Client ID de la credencial "Web" va en:
   - `budsound_backend/.env` → `GOOGLE_CLIENT_ID=...` (verifica el idToken
     contra esta audiencia, ver `google-auth.service.js`).
   - Al correr la app → `flutter run
     --dart-define=GOOGLE_SERVER_CLIENT_ID=...` (mismo valor — ver
     `lib/core/google_auth_config.dart`). Sin este define, el botón de
     Google muestra "todavía no está configurado" en vez de intentar un
     flujo roto.
5. Probar con el usuario de Google agregado como "test user" en el paso 2.
   La primera vez que alguien nuevo inicia sesión con Google, BudSound
   pregunta el rol (Participante/DJ) antes de crear la cuenta — Google no
   sabe esa parte.

## Problemas conocidos del entorno

- **Windows + espacio en la ruta de usuario (RESUELTO en este equipo):** si
  el usuario de Windows tiene un espacio en el nombre
  (ej. `C:\Users\Gabriel Sepulveda\...`), `flutter run`/`flutter build`
  puede fallar con `Building native assets for package:objective_c failed`
  — un bug del hook runner de Dart (no de este proyecto) que se dispara
  cuando algún paquete necesita compilar bindings nativos y la ruta tiene
  espacios. En este repo venía de `audioplayers` (vía
  `path_provider_foundation` → `objective_c`); al eliminar `audioplayers`
  (ver riesgo de previews arriba) el problema desapareció por completo, sin
  ni siquiera necesitar mover carpetas. Si vuelve a aparecer con algún
  paquete nuevo: mover tanto el SDK de Flutter como el proyecto a rutas sin
  espacios (ej. `C:\dev\flutter`, `C:\dev\BudSound`) lo soluciona sin tocar
  la cuenta de Windows; `flutter upgrade` no lo arregla por sí solo
  (probado).
- **`flutter analyze` sí funciona** en este entorno (no depende de los
  hooks nativos); úsalo para verificar el código Dart cuando `flutter run`
  no esté disponible.
- **Compilar para Android falla con `Unable to establish loopback
  connection` (RESUELTO):** el build de Gradle/Kotlin necesita abrir un
  socket local (`localhost`) para hablar consigo mismo, y el Firewall de
  Windows puede bloquear esa conexión para un proceso Java nuevo (recién
  instalado) porque nadie contestó la ventana de "permitir acceso" — sobre
  todo si el build se lanza desde un proceso en segundo plano que no puede
  mostrar esa ventana. Solución: `org.gradle.daemon=false` en
  `android/gradle.properties` (ya aplicado en este repo) evita que el
  daemon de Gradle necesite ese socket; si aparece en otro paquete de la
  cadena de build (Kotlin, AAPT2), correr `flutter run` desde una terminal
  interactiva propia (no en segundo plano) para poder aceptar la ventana
  de Windows Firewall cuando aparezca. Confirmado que vuelve a pasar si se
  reinstala el JDK (Windows ve un `java.exe` "nuevo" aunque la ruta sea la
  misma) — mismo arreglo: terminal interactiva propia, aceptar la ventana.
- **Se necesita JDK 17+ para compilar Android:** el proyecto usa Gradle
  9 / AGP 9 (`android/gradle/wrapper/gradle-wrapper.properties`,
  `android/settings.gradle.kts`), que no corren con Java 8. Si `flutter
  run -d <android>` falla con `JAVA_HOME is set to an invalid directory`
  o simplemente con una versión de Java muy vieja, instalar Eclipse
  Temurin 17 (`winget install EclipseAdoptium.Temurin.17.JDK`) y apuntar
  `JAVA_HOME` ahí.
- **Android SDK sin `cmdline-tools`:** en esta máquina el SDK de Android
  está instalado pero sin `avdmanager`/`sdkmanager` (Android Studio no está
  instalado). Para crear un emulador nuevo hay que armar la carpeta del AVD
  a mano en `%USERPROFILE%\.android\avd\` copiando la estructura de un AVD
  existente y apuntando a una imagen de sistema `x86_64` (no `x86` — las
  versiones recientes de Flutter ya no soportan emuladores de 32 bits).
- **El pago se queda colgado en "Procesando pago..." (RESUELTO —
  emulador con poca RAM):** el AVD `Pixel_4_API_35` venía con
  `hw.ramSize = 2048` (2 GB) por defecto — de sobra para la mayoría de las
  pantallas, pero no para tener Flutter en modo debug y un WebView
  cargando el SDK de MercadoPago al mismo tiempo. El síntoma es engañoso:
  no hay ningún error de red ni de JS, porque Android mata el proceso del
  WebView por falta de memoria a mitad del pago (`adb logcat` muestra
  `Renderer process crash detected` seguido de `exited due to signal 9
  (Killed)` — señal 9 = SIGKILL del low-memory killer del sistema, no un
  crash de la app). Se subió a `hw.ramSize = 4096` y `vm.heapSize = 512`
  en `%USERPROFILE%\.android\avd\Pixel_4_API_35.avd\config.ini` — hace
  falta un **cold boot** para que tome el cambio (`emulator -avd
  Pixel_4_API_35 -no-snapshot-load`), un resume normal desde snapshot no
  alcanza porque el snapshot guarda el estado de memoria viejo. Si vuelve
  a pasar con otro AVD, revisar `hw.ramSize` ahí primero antes de asumir
  que es un bug de código — ya se investigó dos veces como si fuera de
  red (ver DECISIONES_TECNICAS.md, entradas 27) antes de encontrar esta
  causa.

## Pruebas automatizadas

Implementadas 2026-11-29 (ver `docs/pruebas/plan-de-pruebas.md` para el
detalle caso por caso y la evidencia de cada corrida): 5 unitarias + 5 de
seguridad + 5 de integración + 4 de rendimiento, con Jest (+ supertest para
integración/rendimiento), en `budsound_backend/tests/`.

- `npm test` (unitarias + seguridad): no necesitan Postgres corriendo ni
  credenciales reales de MercadoPago — todo lo externo va mockeado.
- `npm run test:integration` / `npm run test:performance`: sí necesitan el
  Postgres local del propio `docker-compose.yml` del proyecto
  (`docker compose up -d postgres`, nunca la base de Railway) — ver el
  plan de pruebas para el paso a paso completo.

Las de seguridad verifican, de forma automática y repetible, varios de los
hallazgos ya corregidos en la auditoría de octubre (sección de arriba):
que `requireAuth` rechaza tokens de checkout reusados como sesión completa,
que un token de checkout no sirve para otro evento, que los errores no
controlados no filtran detalles internos, que el webhook de MercadoPago
valida que `paymentId` sea numérico, y que el nombre de un evento no puede
inyectar HTML/JS en la pantalla pública de display. Las de integración
prueban los mismos flujos de punta a punta contra una base de datos real
(registro/login, ciclo de vida de un evento, comisión de una propina
aceptada, validación de monto, autorización entre DJs). Las de rendimiento
miden latencia de lectura, throughput concurrente, escritura concurrente
(varios Participantes pidiendo canciones a la vez) y una consulta agregada
sobre un historial moderado — todas con márgenes generosos, pensadas para
detectar una regresión grosera, no para cronometrar al milisegundo.

## Convenciones (ir completando a medida que el equipo decida)

- Idioma del código (nombres de variables, funciones): inglés.
- Idioma de comentarios y documentación: español.
- Commits: seguir un formato consistente (a definir por el equipo — sugerido
  Conventional Commits).
- Este archivo se debe mantener al día si cambia una decisión de arquitectura
  o de negocio — es la fuente de verdad para cualquiera (o cualquier
  instancia de Claude Code) que entre a este repo por primera vez.
