const { validarMonto, MONTO_MIN, MONTO_MAX } = require('../../src/utils/validarMonto');

describe('validarMonto', () => {
  test('acepta un monto válido dentro de rango y múltiplo de 50', () => {
    expect(validarMonto(1000)).toEqual({ valido: true, mensaje: null });
  });

  test('acepta los dos bordes exactos del rango ($500 y $20.000)', () => {
    expect(validarMonto(MONTO_MIN).valido).toBe(true);
    expect(validarMonto(MONTO_MAX).valido).toBe(true);
  });

  test('rechaza un monto por debajo del mínimo', () => {
    const resultado = validarMonto(100);
    expect(resultado.valido).toBe(false);
    expect(resultado.mensaje).toMatch(/entre \$500 y \$20000/);
  });

  test('rechaza un monto por encima del máximo', () => {
    expect(validarMonto(50000).valido).toBe(false);
  });

  test('rechaza un monto que no es múltiplo de 50', () => {
    expect(validarMonto(1030).valido).toBe(false);
  });
});
