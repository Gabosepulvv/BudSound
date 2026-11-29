// `mercadopago.service.js#credencialesListas()` decide, en cada request real,
// si se usa el flujo de pago de verdad o el simulado (ver CLAUDE.md,
// `simulate-approval`). Lee `env.mercadopago.accessToken` una sola vez al
// cargar el módulo, así que cada caso aquí reinicia el registro de módulos
// de Jest y vuelve a `require` con un `MERCADOPAGO_ACCESS_TOKEN` distinto en
// `process.env`, para probar la regla real sin tocar el `.env` del proyecto.
describe('mercadopagoService.credencialesListas', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  function cargarServicioCon(accessToken) {
    process.env.MERCADOPAGO_ACCESS_TOKEN = accessToken;
    // eslint-disable-next-line global-require
    return require('../../src/services/mercadopago.service');
  }

  test('sin token configurado (string vacío), no hay credenciales reales', () => {
    expect(cargarServicioCon('').credencialesListas()).toBe(false);
  });

  test('con el placeholder de .env.example, no cuenta como real', () => {
    expect(cargarServicioCon('PLACEHOLDER').credencialesListas()).toBe(false);
  });

  test('con un token de sandbox real (TEST-...), sí cuenta como configurado', () => {
    expect(cargarServicioCon('TEST-1234567890-abcdef').credencialesListas()).toBe(true);
  });

  test('con un token de producción real (APP_USR-...), sí cuenta como configurado', () => {
    expect(cargarServicioCon('APP_USR-1234567890-abcdef').credencialesListas()).toBe(true);
  });
});
