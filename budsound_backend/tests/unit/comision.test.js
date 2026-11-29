const { calcularComision } = require('../../src/utils/comision');

describe('calcularComision', () => {
  test('calcula 18% de comisión y el neto correcto (ejemplo real de la landing)', () => {
    // Mismos números que la tarjeta "Resumen del evento" de la landing page:
    // bruta $14.200 -> comisión $2.556 -> neta $11.644.
    const { comisionClp, montoNetoClp } = calcularComision(14200, 0.18);
    expect(comisionClp).toBe(2556);
    expect(montoNetoClp).toBe(11644);
  });

  test('redondea la comisión al entero más cercano (CLP no tiene centavos)', () => {
    // 1000 * 0.18 = 180 exacto, sin redondeo necesario.
    expect(calcularComision(1000, 0.18).comisionClp).toBe(180);
    // 999 * 0.18 = 179.82 -> redondea a 180.
    expect(calcularComision(999, 0.18).comisionClp).toBe(180);
  });

  test('comisión + neto siempre suman exactamente el monto bruto', () => {
    for (const monto of [500, 750, 1000, 5000, 14200, 20000]) {
      const { comisionClp, montoNetoClp } = calcularComision(monto, 0.18);
      expect(comisionClp + montoNetoClp).toBe(monto);
    }
  });

  test('con comisión 0 (tasa en 0), todo el monto es neto', () => {
    const { comisionClp, montoNetoClp } = calcularComision(1000, 0);
    expect(comisionClp).toBe(0);
    expect(montoNetoClp).toBe(1000);
  });
});
