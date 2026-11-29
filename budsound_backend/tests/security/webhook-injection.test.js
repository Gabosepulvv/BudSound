// El webhook de MercadoPago (`POST /webhooks/mercadopago`) no tiene sesión
// — lo llama MercadoPago directo, sin JWT — y el `data.id` que manda se usa
// tal cual para armar la URL de la API real (`/v1/payments/${paymentId}`,
// ver mercadopago.service.js). Sin validar que sea puramente numérico,
// alguien podría mandar un "id" con `/`, `..` o comillas e intentar que esa
// llamada golpee una ruta distinta de la API de MercadoPago usando nuestro
// access token. Esta prueba confirma que un id no-numérico nunca llega a
// dispararle una llamada real a MercadoPago.
jest.mock('../../src/services/mercadopago.service', () => ({
  credencialesListas: jest.fn(() => true),
  obtenerPago: jest.fn(),
}));
// Solo para que el único caso "válido" (id numérico) no intente conectarse
// a una base de datos real al seguir con el flujo después de la
// validación — lo que a esta prueba le importa es si `obtenerPago` se
// llamó o no, no qué pasa después.
jest.mock('../../src/models/transaction.model', () => ({
  buscarPorMpPaymentId: jest.fn().mockResolvedValue(null),
}));

const mercadopagoService = require('../../src/services/mercadopago.service');
const { webhook } = require('../../src/controllers/payment.controller');

function mockRes() {
  const res = {};
  res.sendStatus = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('Seguridad: webhook de MercadoPago valida el paymentId', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mercadopagoService.credencialesListas.mockReturnValue(true);
  });

  test.each([
    ['con una barra para intentar cambiar de endpoint', '123/../customers'],
    ['con una inyección tipo SQL', "1; DROP TABLE transactions;--"],
    ['con texto en vez de un número', 'abc'],
    ['vacío', ''],
  ])('ignora un data.id malicioso %s y NUNCA llama a la API de MercadoPago', async (_desc, idMalicioso) => {
    const req = { query: { type: 'payment', 'data.id': idMalicioso }, body: {} };
    const res = mockRes();

    await webhook(req, res, () => {});

    expect(mercadopagoService.obtenerPago).not.toHaveBeenCalled();
    expect(res.sendStatus).toHaveBeenCalledWith(200);
  });

  test('un data.id puramente numérico sí pasa la validación y dispara la consulta real', async () => {
    mercadopagoService.obtenerPago.mockResolvedValue({ id: 999, status: 'approved' });
    const req = { query: { type: 'payment', 'data.id': '999' }, body: {} };
    const res = mockRes();

    await webhook(req, res, () => {});

    expect(mercadopagoService.obtenerPago).toHaveBeenCalledWith('999');
  });
});
