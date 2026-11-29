const request = require('supertest');
const { app, pool } = require('./_app');
const { registrarUsuario, datosEventoValido } = require('./_fixtures');

// Confirma, contra la base de datos real (no middlewares aislados), que un
// DJ no puede gestionar el evento ni las solicitudes de OTRO DJ, aunque
// tenga una sesión perfectamente válida — complementa las pruebas de
// seguridad de auth.middleware.js, que prueban la regla en aislado.
describe('Integración: un DJ no puede gestionar el evento de otro DJ', () => {
  let djA;
  let djB;
  let participante;
  let eventoDeA;
  let solicitudDeA;

  beforeAll(async () => {
    djA = await registrarUsuario(app, { role: 'DJ', prefijo: 'cross-djA' });
    djB = await registrarUsuario(app, { role: 'DJ', prefijo: 'cross-djB' });
    participante = await registrarUsuario(app, { role: 'PARTICIPANTE', prefijo: 'cross-part' });

    const creado = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${djA.token}`)
      .send(datosEventoValido());
    eventoDeA = creado.body.event;

    const pedido = await request(app)
      .post(`/api/events/${eventoDeA.id}/requests`)
      .set('Authorization', `Bearer ${participante.token}`)
      .send({
        itunesTrackId: 1,
        titulo: 'Canción',
        artista: 'Artista',
        montoClp: 500,
        terminosAceptados: true,
      });
    solicitudDeA = pedido.body.request;
  });

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE email IN ($1, $2, $3)', [
      djA.email,
      djB.email,
      participante.email,
    ]);
    await pool.end();
  });

  test('DJ-B no puede ver la cola de solicitudes del evento de DJ-A (403)', async () => {
    const res = await request(app)
      .get(`/api/events/${eventoDeA.id}/requests`)
      .set('Authorization', `Bearer ${djB.token}`);
    expect(res.status).toBe(403);
  });

  test('DJ-B no puede aceptar una solicitud del evento de DJ-A (403)', async () => {
    const res = await request(app)
      .patch(`/api/requests/${solicitudDeA.id}/accept`)
      .set('Authorization', `Bearer ${djB.token}`);
    expect(res.status).toBe(403);
  });

  test('DJ-B no puede cerrar el evento de DJ-A (403)', async () => {
    const res = await request(app)
      .patch(`/api/events/${eventoDeA.id}/close`)
      .set('Authorization', `Bearer ${djB.token}`);
    expect(res.status).toBe(403);
  });

  test('DJ-A (el dueño real) sí puede ver su propia cola (200)', async () => {
    const res = await request(app)
      .get(`/api/events/${eventoDeA.id}/requests`)
      .set('Authorization', `Bearer ${djA.token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.requests)).toBe(true);
  });
});
