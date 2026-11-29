const request = require('supertest');

// Registra una cuenta nueva (vía la API real, no insertando filas a mano)
// y devuelve su token + usuario — helper compartido por las pruebas de
// integración que necesitan un DJ o un Participante ya logueado.
async function registrarUsuario(app, { role, prefijo }) {
  // En minúsculas a propósito: el backend guarda el email con
  // `.toLowerCase()` (ver auth.controller.js#registrar) — si acá quedara
  // con mayúsculas, el DELETE de limpieza en los `afterAll` no encontraría
  // la fila real y la dejaría huérfana en la base de datos de pruebas.
  const email =
    `it-${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@ejemplo.com`.toLowerCase();
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      email,
      password: 'clave12345',
      role,
      nombre: 'Prueba',
      apellido: 'Integración',
      ...(role === 'DJ' ? { nombreArtistico: `DJ Prueba ${prefijo}` } : {}),
    });
  if (res.status !== 201) {
    throw new Error(`No se pudo registrar el usuario de prueba: ${JSON.stringify(res.body)}`);
  }
  return { token: res.body.token, user: res.body.user, email };
}

function datosEventoValido(overrides = {}) {
  return {
    nombre: 'Evento de prueba de integración',
    horaInicio: '20:00',
    horaFin: '23:00',
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-01',
    generos: ['Variado'],
    ...overrides,
  };
}

module.exports = { registrarUsuario, datosEventoValido };
