const request = require('supertest');
const { app, pool } = require('./_app');
const { registrarUsuario, datosEventoValido } = require('./_fixtures');

// Ciclo de vida completo de un evento contra la base de datos real: el DJ
// lo crea, el Participante se une por código mientras está ACTIVO, el DJ
// no puede abrir uno segundo mientras el primero siga activo, lo cierra, y
// a partir de ahí nadie más puede unirse a ese código.
describe('Integración: ciclo de vida de un evento', () => {
  let dj;
  let participante;
  let evento;

  beforeAll(async () => {
    dj = await registrarUsuario(app, { role: 'DJ', prefijo: 'evt-dj' });
    participante = await registrarUsuario(app, { role: 'PARTICIPANTE', prefijo: 'evt-part' });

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

  test('el evento recién creado queda ACTIVO con un código único', () => {
    expect(evento.status).toBe('ACTIVO');
    expect(evento.code).toMatch(/^[A-Z0-9]+$/);
  });

  test('un Participante puede encontrar el evento por código mientras está ACTIVO', async () => {
    const res = await request(app)
      .get(`/api/events/code/${evento.code}`)
      .set('Authorization', `Bearer ${participante.token}`);

    expect(res.status).toBe(200);
    expect(res.body.event.nombre).toBe(evento.nombre);
  });

  test('el DJ no puede tener dos eventos ACTIVO a la vez (409)', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${dj.token}`)
      .send(datosEventoValido({ nombre: 'Evento duplicado' }));

    expect(res.status).toBe(409);
  });

  test('al cerrar el evento, un Participante ya no puede encontrarlo por código (409)', async () => {
    const cierre = await request(app)
      .patch(`/api/events/${evento.id}/close`)
      .set('Authorization', `Bearer ${dj.token}`);
    expect(cierre.status).toBe(200);
    expect(cierre.body.event.status).toBe('CERRADO');

    const busqueda = await request(app)
      .get(`/api/events/code/${evento.code}`)
      .set('Authorization', `Bearer ${participante.token}`);

    expect(busqueda.status).toBe(409);
    expect(busqueda.body.error).toMatch(/ya fue cerrado/i);
  });
});
