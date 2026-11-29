# Plan de Pruebas + Evidencias — BudSound (backend)

Cubre el requisito de la metodología del ramo ("6. Pruebas" en el Anexo de
Artefactos): unitarias, de seguridad, de integración y de rendimiento, con
sus resultados documentados.

## Herramienta y cómo correrlas

- **Framework:** [Jest](https://jestjs.io/) 29 + [supertest](https://github.com/ladjs/supertest) 7,
  agregados como devDependency de `budsound_backend` (`package.json`).
- **Ubicación:** `budsound_backend/tests/{unit,security,integration,performance}/`.
- **Comandos** (desde `budsound_backend/`):
  ```
  npm install              # instala Jest/supertest si no están
  npm test                 # unitarias + seguridad (10 suites) — sin infra
  npm run test:unit
  npm run test:security
  npm run test:integration # necesita Postgres local (ver abajo)
  npm run test:performance # necesita Postgres local (ver abajo)
  npm run test:all         # las 4 categorías, en ese orden
  ```
- **Unitarias y de seguridad:** no requieren PostgreSQL corriendo ni
  credenciales reales de MercadoPago — todas las dependencias externas
  están *mockeadas* con `jest.mock(...)` donde hace falta. Rápidas (~1.2s
  en total) y deterministas.
- **Integración y rendimiento:** corren contra un Postgres real (no
  mockeado) — el mismo `docker-compose.yml` del proyecto, servicio
  `postgres`, nunca contra la base de datos de producción de Railway. Antes
  de correrlas:
  ```
  docker compose up -d postgres
  cd budsound_backend
  npm run db:migrate   # solo la primera vez, o si el volumen es nuevo
  npm run test:integration
  npm run test:performance
  ```
  `tests/integration/_env.js` fuerza `MERCADOPAGO_ACCESS_TOKEN`,
  `BREVO_API_KEY`, etc. vacíos y `BUDSOUND_COMMISSION_RATE=0.18` para el
  proceso de pruebas — así el resultado no depende de qué tenga el `.env`
  local de quien las corra, y nunca se llama a MercadoPago/Brevo de
  verdad. Cada prueba registra sus propios usuarios de prueba (emails
  únicos con timestamp) y los borra en su `afterAll` — no dejan basura ni
  tocan filas de otra persona en la base de datos local.

## Resumen de las 4 corridas (evidencia real, 2026-11-29)

```
# npm test (unitarias + seguridad)
Test Suites: 10 passed, 10 total
Tests:       40 passed, 40 total
Time:        1.245 s

# npm run test:integration
Test Suites: 5 passed, 5 total
Tests:       19 passed, 19 total
Time:        4.992 s

# npm run test:performance
Test Suites: 4 passed, 4 total
Tests:       4 passed, 4 total
Time:        4.292 s
```

---

## Pruebas unitarias (5)

Cada una prueba una función pura extraída del código real del backend —no
una reimplementación aparte de la lógica— así que si alguien rompe el
comportamiento real, la prueba también se rompe.

### U1 — `escapeHtml` escapa correctamente HTML/JS peligroso
- **Archivo:** `tests/unit/escapeHtml.test.js`
- **Código bajo prueba:** `src/utils/escapeHtml.js` (antes vivía triplicado
  e idéntico en `auth.controller.js`, `checkout.controller.js` y
  `display.controller.js`; se unificó en un solo módulo para esta prueba).
- **Objetivo:** confirmar que `&`, `<`, `>`, `"` y `'` siempre se convierten
  a su entidad HTML, que un texto normal no se altera, y que valores
  `null`/`undefined`/numéricos no rompen la función.
- **Resultado esperado:** las 4 aserciones pasan.
- **Resultado obtenido:** ✅ PASS (4/4).

### U2 — `validarMonto` aplica el rango de propina ($500–$20.000, múltiplos de $50)
- **Archivo:** `tests/unit/validarMonto.test.js`
- **Código bajo prueba:** `src/utils/validarMonto.js` (extraído de
  `request.controller.js`, que antes tenía esta validación inline).
- **Objetivo:** confirmar que el monto válido y los dos bordes exactos
  pasan, y que un monto bajo el mínimo, sobre el máximo, o que no es
  múltiplo de $50 se rechaza con el mensaje correcto.
- **Resultado esperado:** las 5 aserciones pasan.
- **Resultado obtenido:** ✅ PASS (5/5).

### U3 — `calcularComision` calcula bien la comisión de BudSound (18%)
- **Archivo:** `tests/unit/comision.test.js`
- **Código bajo prueba:** `src/utils/comision.js` (extraído de
  `request.controller.js`, que lo calculaba inline en dos lugares
  distintos con `Math.round`).
- **Objetivo:** confirmar el cálculo con los mismos números que aparecen en
  la landing page ($14.200 bruto → $2.556 comisión → $11.644 neto),
  redondeo correcto al peso más cercano, que comisión + neto siempre
  sumen el bruto exacto, y el caso borde de tasa 0%.
- **Resultado esperado:** las 4 aserciones pasan.
- **Resultado obtenido:** ✅ PASS (4/4).

### U4 — `mercadopagoService.credencialesListas()` detecta bien si hay credenciales reales
- **Archivo:** `tests/unit/credencialesMercadoPago.test.js`
- **Código bajo prueba:** `src/services/mercadopago.service.js` (sin
  modificar; se prueba recargando el módulo con distintos valores de
  `MERCADOPAGO_ACCESS_TOKEN` en `process.env`).
- **Objetivo:** confirmar que un token vacío o que todavía diga
  `PLACEHOLDER` (como trae `.env.example`) NO cuenta como configurado, y
  que un token de sandbox (`TEST-...`) o de producción (`APP_USR-...`) sí.
  Esta es la regla que decide, en cada pago real, si se usa el flujo real
  de MercadoPago o el simulado.
- **Resultado esperado:** las 4 aserciones pasan.
- **Resultado obtenido:** ✅ PASS (4/4).

### U5 — El token de checkout (JWT de alcance acotado) firma/verifica/vence correctamente
- **Archivo:** `tests/unit/checkoutToken.test.js`
- **Código bajo prueba:** mecanismo real de `jsonwebtoken` + `env.jwtSecret`,
  con el mismo payload que arma
  `request.controller.js#emitirTokenCheckout` (`sub`, `email`, `role`,
  `scope: 'checkout'`, `eventId`).
- **Objetivo:** confirmar que un token recién firmado se verifica y
  devuelve el payload esperado, que su vigencia es de 15 minutos exactos,
  que un token vencido es rechazado, y que un token con la firma
  adulterada o firmado con otra clave nunca pasa `jwt.verify`.
- **Resultado esperado:** las 5 aserciones pasan.
- **Resultado obtenido:** ✅ PASS (5/5).

---

## Pruebas de seguridad (5)

Corresponden directamente a riesgos ya identificados y corregidos en la
auditoría de seguridad de octubre (ver `CLAUDE.md`, sección "Revisión de
seguridad del backend/app") — estas pruebas dejan esa corrección
verificada de forma automática y repetible, en vez de confiar solo en que
"se probó a mano una vez".

### S1 — `requireAuth` exige sesión válida y rechaza tokens de alcance acotado
- **Archivo:** `tests/security/auth-middleware.test.js`
- **Código bajo prueba:** `src/middleware/auth.middleware.js#requireAuth`.
- **Objetivo / escenario de ataque:** que nadie pueda llamar a una ruta
  protegida (crear eventos, ver perfil, etc.) sin sesión, con un JWT
  inválido, o reutilizando un token de checkout (pensado solo para pagar
  una propina puntual) como si fuera una sesión completa.
- **Resultado esperado:** sin header → 401; JWT inválido → 401; token de
  checkout → 401; token de sesión normal → deja pasar y llena `req.user`.
- **Resultado obtenido:** ✅ PASS (4/4).

### S2 — El token de checkout no sirve para otro evento que no sea el suyo
- **Archivo:** `tests/security/checkout-scope.test.js`
- **Código bajo prueba:** `src/middleware/auth.middleware.js#requireAuthOrCheckoutScope`.
- **Objetivo / escenario de ataque:** alguien captura un token de checkout
  válido (ej. interceptando el tráfico de su propio celular) e intenta
  reusarlo contra la ruta de creación de solicitudes de OTRO evento.
- **Resultado esperado:** mismo evento → pasa; evento distinto → 403;
  scope desconocido → 401.
- **Resultado obtenido:** ✅ PASS (3/3).

### S3 — Los errores no controlados nunca filtran detalles internos al cliente
- **Archivo:** `tests/security/error-middleware.test.js`
- **Código bajo prueba:** `src/middleware/error.middleware.js#errorHandler`.
- **Objetivo / escenario de ataque:** un error inesperado (de `pg`, de una
  librería, un bug) podría traer en su mensaje nombres de tabla/columna o
  rutas de archivo — información útil para un atacante que está mapeando
  el sistema.
- **Resultado esperado:** error no controlado → el cliente recibe
  "Error interno del servidor." genérico (nunca el mensaje real), pero SÍ
  queda en el log del servidor para poder depurarlo; un `ApiError`
  intencional (ej. 409 "evento ya cerrado") sí muestra su mensaje tal cual
  y nunca se loguea como si fuera un bug.
- **Resultado obtenido:** ✅ PASS (4/4).

### S4 — El webhook de MercadoPago valida que `paymentId` sea puramente numérico
- **Archivo:** `tests/security/webhook-injection.test.js`
- **Código bajo prueba:** `src/controllers/payment.controller.js#webhook`.
- **Objetivo / escenario de ataque:** el webhook no tiene sesión (lo llama
  MercadoPago directo) y el `data.id` que manda se usa tal cual para armar
  la URL real contra la API de MercadoPago. Sin validar, alguien podría
  mandar un id con `/`, `..` o una inyección tipo SQL e intentar que esa
  llamada golpee otra ruta de la API usando el access token del servidor.
- **Resultado esperado:** un id con `/`, con texto de inyección SQL, con
  letras, o vacío → se ignora (200, nunca llama a MercadoPago); un id
  puramente numérico → sí dispara la consulta real.
- **Resultado obtenido:** ✅ PASS (5/5).

### S5 — XSS: el nombre del evento se escapa en la página pública de display (QR)
- **Archivo:** `tests/security/xss-display.test.js`
- **Código bajo prueba:** `src/controllers/display.controller.js#paginaDisplay`.
- **Objetivo / escenario de ataque:** la pantalla `/display/:code` (pensada
  para una TV/tablet del local, sin login) incrusta el nombre del evento
  directo en el HTML. Un DJ (o alguien con el código de un evento ajeno)
  podría ponerle a su evento un nombre con `<script>` o con comillas que
  escapen un atributo HTML, para ejecutar JS en la pantalla de cualquiera
  que abra ese link.
- **Resultado esperado:** un nombre con `<script>...</script>` llega
  escapado (`&lt;script&gt;`), nunca como HTML ejecutable; comillas en el
  nombre no logran cerrar un atributo HTML abierto.
- **Resultado obtenido:** ✅ PASS (2/2).

---

---

## Pruebas de integración (5)

A diferencia de las unitarias, estas SÍ cruzan todas las capas reales:
ruta HTTP → middleware de auth → controller → modelo → Postgres real
(vía `supertest` contra la app completa, `tests/integration/_app.js`).
Nada de base de datos está mockeado.

### I1 — Ciclo completo de registro + login
- **Archivo:** `tests/integration/auth-cycle.test.js`
- **Objetivo:** registrar una cuenta nueva devuelve token + usuario; un
  segundo registro con el mismo correo da 409; login con la contraseña
  correcta/incorrecta da 200/401; `GET /api/auth/me` con el token emitido
  devuelve el usuario correcto (y nunca el hash de la contraseña).
- **Resultado obtenido:** ✅ PASS (5/5).

### I2 — Ciclo de vida de un evento (crear → unirse → cerrar)
- **Archivo:** `tests/integration/event-lifecycle.test.js`
- **Objetivo:** el DJ crea un evento (queda ACTIVO con código único); un
  Participante lo encuentra por código; el DJ no puede tener dos eventos
  ACTIVO a la vez (409); al cerrarlo, ese código deja de encontrarse (409
  "ya fue cerrado") para cualquiera que lo busque después.
- **Resultado obtenido:** ✅ PASS (4/4).

### I3 — Solicitud con propina → aceptar → comisión correcta en la BD
- **Archivo:** `tests/integration/request-commission.test.js`
- **Objetivo:** un Participante pide una canción con $1.000 de propina; el
  DJ la acepta; la transacción que queda en la base de datos real trae
  `comision_clp = 180` y `monto_neto_clp = 820` (18% de $1.000) — mismo
  número que la prueba unitaria U3, ahora verificado de punta a punta.
- **Resultado obtenido:** ✅ PASS (2/2).

### I4 — La API rechaza montos fuera de rango (no solo la UI)
- **Archivo:** `tests/integration/monto-validation.test.js`
- **Objetivo:** un monto bajo $500, sobre $20.000, o que no es múltiplo de
  $50 da 400 al pegarle directo al endpoint `POST /:eventId/requests`
  (saltándose la app) — la "última barrera" de `validarMonto` (U2) sí
  está conectada de verdad en la ruta real.
- **Resultado obtenido:** ✅ PASS (4/4).

### I5 — Un DJ no puede gestionar el evento de otro DJ
- **Archivo:** `tests/integration/cross-user-authorization.test.js`
- **Objetivo:** con dos cuentas DJ reales y sesiones válidas, DJ-B no puede
  ver la cola, aceptar una solicitud, ni cerrar el evento de DJ-A (403 en
  los tres casos) — mismo chequeo `event.dj_id !== req.user.sub` que las
  pruebas de seguridad de `auth.middleware.js` prueban en aislado, acá
  verificado contra la base de datos real.
- **Resultado obtenido:** ✅ PASS (4/4).

---

## Pruebas de rendimiento (4)

Umbrales deliberadamente generosos (el objetivo es detectar una
regresión grosera — ej. un N+1 nuevo, una query sin índice — corriendo
local en Docker, no cronometrar al milisegundo contra producción).

### P1 — Latencia de lectura de un evento por código
- **Archivo:** `tests/performance/read-latency.test.js`
- **Objetivo:** 50 lecturas secuenciales de `GET /api/events/code/:code`
  (el endpoint que la app golpea constantemente durante un evento en
  vivo) con promedio bajo 150ms y p95 bajo 300ms.
- **Resultado obtenido:** ✅ PASS — promedio 3.9ms, p95 5ms, máx 6ms.

### P2 — Throughput con 50 lecturas concurrentes
- **Archivo:** `tests/performance/concurrent-reads.test.js`
- **Objetivo:** 50 llamadas concurrentes a `/api/health` (que sí toca
  Postgres, `SELECT 1`) responden todas 200 y el conjunto termina bajo 2
  segundos — confirma que el pool de conexiones de `pg` las atiende en
  paralelo en vez de hacerlas esperar en fila.
- **Resultado obtenido:** ✅ PASS — 50 lecturas concurrentes en 104ms.

### P3 — 15 solicitudes de canción concurrentes al mismo evento
- **Archivo:** `tests/performance/concurrent-song-requests.test.js`
- **Objetivo:** el escenario real más exigente (varios Participantes
  pidiendo canciones al mismo tiempo apenas arranca el evento, ver
  CLAUDE.md riesgo "Congestión de red"): 15 solicitudes en paralelo deben
  crearse todas (201), sin ids repetidos, bajo 4 segundos. Deezer
  (servicio externo de BPM) va mockeado para medir el tiempo propio del
  backend, no la red de un tercero.
- **Resultado obtenido:** ✅ PASS — 15 solicitudes concurrentes en 47ms.

### P4 — Consulta agregada de estadísticas sobre historial moderado
- **Archivo:** `tests/performance/aggregate-stats.test.js`
- **Objetivo:** sembrando 30 eventos cerrados con 150 solicitudes
  aceptadas/transacciones aprobadas (directo por SQL, para no medir el
  tiempo de sembrar sino el de consultar), `GET /api/events/stats/mine`
  —el mismo `SUM`/`COUNT` con `::int` arreglado hoy— responde bajo 500ms
  y con los números agregados correctos como `number` real (no string).
- **Resultado obtenido:** ✅ PASS — 8ms.

---

## Refactors hechos para que estas pruebas fueran reales (no simuladas)

En vez de reimplementar la lógica aparte solo para poder testearla, se
extrajeron 3 funciones que antes vivían *inline* o *duplicadas* dentro de
los controllers, a módulos propios en `src/utils/` — mismo comportamiento,
ahora con dueño único y cubierto por prueba:

| Antes | Ahora |
|---|---|
| `escapeHtml` copiada igual en 3 controllers | `src/utils/escapeHtml.js`, importada por los 3 |
| Validación de monto inline en `request.controller.js` | `src/utils/validarMonto.js` |
| Cálculo de comisión (`Math.round(...)`) repetido 2 veces en `request.controller.js` | `src/utils/comision.js` |

Los middlewares de seguridad (`auth.middleware.js`, `error.middleware.js`)
y el webhook (`payment.controller.js`) se probaron tal cual están, sin
tocarlos.
