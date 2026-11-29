const { ApiError, errorHandler } = require('../../src/middleware/error.middleware');

// Un error inesperado (bug, excepción de `pg`, de una librería) puede traer
// detalles internos en su mensaje (nombre de tabla/columna, ruta de
// archivo, hasta fragmentos de una query SQL) — eso NUNCA debe llegar al
// cliente. Un ApiError, en cambio, es siempre un mensaje que el código
// eligió a propósito para mostrarse (ej. "Este evento ya fue cerrado."),
// así que sí debe pasar tal cual.
function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('Seguridad: errorHandler no filtra detalles internos', () => {
  let consoleErrorSpy;
  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  test('un error NO controlado (de pg, de una librería) se oculta tras un mensaje genérico', () => {
    const errorInterno = new Error(
      'relation "usuarios_viejos" does not exist at /app/src/models/user.model.js:42',
    );
    const res = mockRes();

    errorHandler(errorInterno, {}, res, () => {});

    expect(res.status).toHaveBeenCalledWith(500);
    const cuerpoEnviado = res.json.mock.calls[0][0];
    expect(cuerpoEnviado.error).toBe('Error interno del servidor.');
    expect(cuerpoEnviado.error).not.toMatch(/usuarios_viejos|user\.model\.js/);
  });

  test('el error interno real SÍ queda registrado en el log del servidor (para poder depurarlo)', () => {
    const errorInterno = new Error('detalle sensible solo para logs');
    errorHandler(errorInterno, {}, mockRes(), () => {});
    expect(consoleErrorSpy).toHaveBeenCalledWith(errorInterno);
  });

  test('un ApiError intencional SÍ muestra su mensaje tal cual (ej. 409 "evento ya cerrado")', () => {
    const errorControlado = new ApiError(409, 'Este evento ya fue cerrado.');
    const res = mockRes();

    errorHandler(errorControlado, {}, res, () => {});

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'Este evento ya fue cerrado.' });
  });

  test('un ApiError NUNCA se loguea como si fuera un bug inesperado', () => {
    const errorControlado = new ApiError(400, 'Falta el campo requerido.');
    errorHandler(errorControlado, {}, mockRes(), () => {});
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
