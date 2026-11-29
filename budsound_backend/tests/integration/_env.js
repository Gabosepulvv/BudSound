// Debe ser el PRIMER require de cualquier prueba de integración, antes de
// tocar '../../src/app' o cualquier cosa que termine cargando
// src/config/env.js. `dotenv.config()` (que corre dentro de env.js) nunca
// pisa una variable que ya esté definida en process.env — aunque sea un
// string vacío — así que fijarlas acá ANTES fuerza el mismo camino
// "integración sin credenciales reales" sin importar qué tenga el .env
// local de quien corra las pruebas: nada de llamadas de verdad a
// MercadoPago/Brevo durante las pruebas de integración.
process.env.MERCADOPAGO_ACCESS_TOKEN = '';
process.env.MERCADOPAGO_CLIENT_ID = '';
process.env.MERCADOPAGO_CLIENT_SECRET = '';
process.env.BREVO_API_KEY = '';
// Fija la comisión al valor real de producción (ver CLAUDE.md, "Modelo de
// negocio") sin importar qué tenga el .env local de quien corra las
// pruebas — si no, un .env local desactualizado haría fallar la prueba de
// comisión sin que el código tenga ningún bug.
process.env.BUDSOUND_COMMISSION_RATE = '0.18';
