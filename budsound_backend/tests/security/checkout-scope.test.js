const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { requireAuthOrCheckoutScope } = require('../../src/middleware/auth.middleware');

// Un token de checkout vence en 15 minutos y vale solo para UN evento
// puntual (ver request.controller.js#emitirTokenCheckout). Esta prueba
// confirma que, aunque alguien reutilice un token de checkout válido
// (firma correcta, no vencido) contra la ruta de OTRO evento, se rechaza
// con 403 en vez de dejarlo crear una solicitud ahí.
function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function tokenDeCheckoutPara(eventId) {
  return jwt.sign(
    { sub: 'participante-1', email: 'p@ejemplo.com', role: 'PARTICIPANTE', scope: 'checkout', eventId },
    env.jwtSecret,
    { expiresIn: '15m' },
  );
}

describe('Seguridad: requireAuthOrCheckoutScope (contención por evento)', () => {
  test('acepta el token de checkout cuando el eventId coincide con la ruta', () => {
    const token = tokenDeCheckoutPara('evento-A');
    const req = {
      headers: { authorization: `Bearer ${token}` },
      params: { eventId: 'evento-A' },
    };
    const res = mockRes();
    const next = jest.fn();

    requireAuthOrCheckoutScope(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.eventId).toBe('evento-A');
  });

  test('rechaza con 403 el mismo token de checkout usado contra OTRO evento', () => {
    const token = tokenDeCheckoutPara('evento-A');
    const req = {
      headers: { authorization: `Bearer ${token}` },
      params: { eventId: 'evento-B' }, // intento de reusar el token en otro evento
    };
    const res = mockRes();
    const next = jest.fn();

    requireAuthOrCheckoutScope(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('rechaza con 401 un token con otro scope distinto de "checkout"', () => {
    const tokenRaro = jwt.sign(
      { sub: 'u1', scope: 'admin-fantasma', eventId: 'evento-A' },
      env.jwtSecret,
      { expiresIn: '15m' },
    );
    const req = {
      headers: { authorization: `Bearer ${tokenRaro}` },
      params: { eventId: 'evento-A' },
    };
    const res = mockRes();
    const next = jest.fn();

    requireAuthOrCheckoutScope(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
