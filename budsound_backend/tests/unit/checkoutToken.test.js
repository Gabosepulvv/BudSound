const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');

// Replica exactamente la forma del payload que arma
// `request.controller.js#emitirTokenCheckout` (sub, email, role, scope,
// eventId) — sin requerir Express ni la base de datos, prueba que el
// mecanismo de firma/verificación en sí (la parte crítica de seguridad)
// funciona como se espera: un token recién firmado se verifica bien, vence
// cuando corresponde, y uno adulterado se rechaza.
function firmarTokenDeCheckout(payload, expiresIn = '15m') {
  return jwt.sign(payload, env.jwtSecret, { expiresIn });
}

describe('Token de checkout (JWT de alcance acotado)', () => {
  const payload = {
    sub: 'participante-123',
    email: 'participante@ejemplo.com',
    role: 'PARTICIPANTE',
    scope: 'checkout',
    eventId: 'evento-abc',
  };

  test('un token recién firmado se verifica y devuelve el mismo payload', () => {
    const token = firmarTokenDeCheckout(payload);
    const decodificado = jwt.verify(token, env.jwtSecret);
    expect(decodificado).toMatchObject(payload);
  });

  test('trae una expiración (exp) coherente con los 15 minutos pactados', () => {
    const token = firmarTokenDeCheckout(payload);
    const decodificado = jwt.verify(token, env.jwtSecret);
    const minutosDeVida = (decodificado.exp - decodificado.iat) / 60;
    expect(minutosDeVida).toBe(15);
  });

  test('un token ya vencido es rechazado por jwt.verify', () => {
    const tokenVencido = firmarTokenDeCheckout(payload, '-1s');
    expect(() => jwt.verify(tokenVencido, env.jwtSecret)).toThrow(/jwt expired/);
  });

  test('un token con la firma adulterada (último carácter cambiado) es rechazado', () => {
    const token = firmarTokenDeCheckout(payload);
    const ultimoCaracter = token.slice(-1);
    const adulterado = token.slice(0, -1) + (ultimoCaracter === 'a' ? 'b' : 'a');
    expect(() => jwt.verify(adulterado, env.jwtSecret)).toThrow(/invalid signature/);
  });

  test('un token firmado con una clave distinta nunca pasa la verificación real', () => {
    const tokenFalso = jwt.sign(payload, 'clave-que-un-atacante-se-inventó', { expiresIn: '15m' });
    expect(() => jwt.verify(tokenFalso, env.jwtSecret)).toThrow();
  });
});
