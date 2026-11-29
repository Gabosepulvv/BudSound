const request = require('supertest');
const { app, pool } = require('./_app');
const { registrarUsuario, datosEventoValido } = require('./_fixtures');

// El rango de la propina ($500–$20.000, múltiplos de $50) no es solo una
// validación de la UI de Flutter — esta prueba confirma que la API real
// también la aplica como "última barrera" si alguien se salta la app y
// pega directo contra el endpoint (mismo CHECK que trae song_requests en
// schema.sql, ver src/utils/validarMonto.js).
describe('Integración: la API rechaza montos fuera de rango', () => {
  let dj;
  let participante;
  let evento;

  beforeAll(async () => {
    dj = await registrarUsuario(app, { role: 'DJ', prefijo: 'monto-dj' });
    participante = await registrarUsuario(app, { role: 'PARTICIPANTE', prefijo: 'monto-part' });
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

  async function pedirCon(montoClp) {
    return request(app)
      .post(`/api/events/${evento.id}/requests`)
      .set('Authorization', `Bearer ${participante.token}`)
      .send({
        itunesTrackId: 1,
        titulo: 'Canción',
        artista: 'Artista',
        montoClp,
        terminosAceptados: true,
      });
  }

  test('rechaza un monto por debajo del mínimo ($100) con 400', async () => {
    const res = await pedirCon(100);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/entre \$500 y \$20000/);
  });

  test('rechaza un monto por encima del máximo ($50.000) con 400', async () => {
    const res = await pedirCon(50000);
    expect(res.status).toBe(400);
  });

  test('rechaza un monto que no es múltiplo de $50 ($1.030) con 400', async () => {
    const res = await pedirCon(1030);
    expect(res.status).toBe(400);
  });

  test('un monto válido ($2.000) sí crea la solicitud (201)', async () => {
    const res = await pedirCon(2000);
    expect(res.status).toBe(201);
  });
});
