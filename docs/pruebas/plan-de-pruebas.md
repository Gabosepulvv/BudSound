# Plan de Pruebas + Evidencias — BudSound (backend)

Cubre el requisito de la metodología del ramo ("6. Pruebas" en el Anexo de
Artefactos): pruebas unitarias y pruebas de seguridad, con sus resultados
documentados. Las pruebas de integración/rendimiento quedan fuera del
alcance de este documento (no se pidieron en esta pasada).

## Herramienta y cómo correrlas

- **Framework:** [Jest](https://jestjs.io/) 29, agregado como devDependency
  de `budsound_backend` (`package.json`).
- **Ubicación:** `budsound_backend/tests/unit/` y `budsound_backend/tests/security/`.
- **Comandos** (desde `budsound_backend/`):
  ```
  npm install     # instala Jest si no está (ya quedó en package.json)
  npm test        # corre las 10 suites (unitarias + seguridad)
  npm run test:unit
  npm run test:security
  ```
- No requieren PostgreSQL corriendo ni credenciales reales de MercadoPago:
  todas las dependencias externas (modelos de base de datos, servicio de
  MercadoPago) están *mockeadas* con `jest.mock(...)` donde hace falta —
  son pruebas rápidas (toda la suite corre en ~1.2 segundos) y deterministas.

## Resumen de la corrida (evidencia real, `npm test`, 2026-11-29)

```
Test Suites: 10 passed, 10 total
Tests:       40 passed, 40 total
Snapshots:   0 total
Time:        1.245 s, estimated 2 s
Ran all test suites.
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
