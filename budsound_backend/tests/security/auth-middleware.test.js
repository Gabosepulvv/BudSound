const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { requireAuth } = require('../../src/middleware/auth.middleware');

// `requireAuth` protege casi toda la API (eventos, solicitudes, perfil,
// pagos). Se invoca directo como función de middleware, con un req/res
// simulados — no hace falta levantar Express ni la base de datos, porque
// esta regla no toca ninguna de las dos.
function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('Seguridad: requireAuth', () => {
  test('rechaza con 401 una request sin encabezado Authorization', () => {
    const req = { headers: {} };
    const res = mockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('rechaza con 401 un token con firma inválida', () => {
    const req = { headers: { authorization: 'Bearer esto-no-es-un-jwt-valido' } };
    const res = mockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('rechaza con 401 un token de checkout (alcance acotado) aunque la firma sea válida', () => {
    // Este es el caso importante: un token emitido solo para pagar una
    // propina (ver request.controller.js#emitirTokenCheckout) NUNCA debe
    // abrir el resto de la API, aunque esté firmado con la misma clave.
    const tokenDeCheckout = jwt.sign(
      { sub: 'u1', email: 'a@b.com', role: 'PARTICIPANTE', scope: 'checkout', eventId: 'e1' },
      env.jwtSecret,
      { expiresIn: '15m' },
    );
    const req = { headers: { authorization: `Bearer ${tokenDeCheckout}` } };
    const res = mockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('acepta un token de sesión normal (sin scope) y deja pasar la request', () => {
    const tokenNormal = jwt.sign(
      { sub: 'u1', email: 'a@b.com', role: 'PARTICIPANTE' },
      env.jwtSecret,
      { expiresIn: '7d' },
    );
    const req = { headers: { authorization: `Bearer ${tokenNormal}` } };
    const res = mockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toMatchObject({ sub: 'u1', role: 'PARTICIPANTE' });
  });
});
