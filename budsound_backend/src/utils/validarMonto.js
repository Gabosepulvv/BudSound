const MONTO_MIN = 500;
const MONTO_MAX = 20000;

// Mismo rango que el CHECK de Postgres (schema.sql, song_requests.monto_clp)
// — se valida también acá para devolverle un mensaje claro al Participante
// en vez de que la solicitud reviente con un error crudo de la base de
// datos si alguien manda un monto fuera de rango (a mano, saltándose la UI).
function validarMonto(monto) {
  if (monto < MONTO_MIN || monto > MONTO_MAX || monto % 50 !== 0) {
    return {
      valido: false,
      mensaje: `El monto debe ser entre $${MONTO_MIN} y $${MONTO_MAX} CLP, en múltiplos de $50.`,
    };
  }
  return { valido: true, mensaje: null };
}

module.exports = { validarMonto, MONTO_MIN, MONTO_MAX };
