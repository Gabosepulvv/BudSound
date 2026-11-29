// Cuánto se queda BudSound de una propina aceptada, y cuánto le llega al DJ
// (ver CLAUDE.md, "Modelo de negocio") — centralizado acá para que el
// cálculo sea exactamente el mismo en todos los lugares que lo necesiten.
function calcularComision(montoBrutoClp, commissionRate) {
  const comisionClp = Math.round(montoBrutoClp * commissionRate);
  const montoNetoClp = montoBrutoClp - comisionClp;
  return { comisionClp, montoNetoClp };
}

module.exports = { calcularComision };
