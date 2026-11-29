const request = require('supertest');
const { app, pool } = require('./_app');
const { registrarUsuario, datosEventoValido } = require('./_fixtures');

// Ciclo completo de una solicitud con propina: el Participante la crea, el
// DJ la acepta, y en la base de datos real queda una transacción con la
// comisión de BudSound (18%) calculada correctamente — sin tocar
// MercadoPago de verdad (ver tests/integration/_env.js).
describe('Integración: solicitud con propina + comisión', () => {
  let dj;
  let participante;
  let evento;

  beforeAll(async () => {
    dj = await registrarUsuario(app, { role: 'DJ', prefijo: 'req-dj' });
    participante = await registrarUsuario(app, { role: 'PARTICIPANTE', prefijo: 'req-part' });

    const creado = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${dj.token}`)
      .send(datosEventoValido());
    evento = creado.body.event;
  });

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE email IN ($1, $2)', [dj.email, participante.email]);
    await pool.end();
  });

  test('el Participante crea una solicitud con propina de $1.000', async () => {
    const res = await request(app)
      .post(`/api/events/${evento.id}/requests`)
      .set('Authorization', `Bearer ${participante.token}`)
      .send({
        itunesTrackId: 123456,
        titulo: 'Canción de prueba',
        artista: 'Artista de prueba',
        montoClp: 1000,
        terminosAceptados: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.request.monto_clp).toBe(1000);
    expect(res.body.request.status).toBe('PENDIENTE');
  });

  test('el DJ acepta la solicitud y queda una transacción con 18% de comisión', async () => {
    const pendientes = await request(app)
      .get(`/api/events/${evento.id}/requests`)
      .set('Authorization', `Bearer ${dj.token}`);
    const solicitud = pendientes.body.requests.find((r) => r.status === 'PENDIENTE');

    const res = await request(app)
      .patch(`/api/requests/${solicitud.id}/accept`)
      .set('Authorization', `Bearer ${dj.token}`);

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('ACEPTADA');
    expect(res.body.pago.status).toBe('APROBADA');
    // 1000 * 0.18 = 180 -> neto 820 (mismo cálculo que tests/unit/comision.test.js).
    expect(res.body.pago.comision_clp).toBe(180);
    expect(res.body.pago.monto_neto_clp).toBe(820);
  });
});
