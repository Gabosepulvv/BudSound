// Mockea Deezer (búsqueda de BPM, "mejor esfuerzo") para medir el tiempo
// propio del backend, no la latencia de una red externa — ver
// src/services/deezer.service.js.
jest.mock('../../src/services/deezer.service', () => ({
  buscarBpm: jest.fn().mockResolvedValue(null),
}));

const request = require('supertest');
const { app, pool } = require('../integration/_app');
const { registrarUsuario, datosEventoValido } = require('../integration/_fixtures');

// El escenario de rendimiento más realista de BudSound: varios Participantes
// pidiendo canciones AL MISMO TIEMPO en el mismo evento (justo cuando
// empieza una fiesta). Simula 15 participantes distintos enviando su
// solicitud en paralelo y confirma que todas se crean bien, sin pisarse
// entre sí (cada una con su propio id) y en un tiempo total razonable.
describe('Rendimiento: solicitudes concurrentes al mismo evento', () => {
  const PARTICIPANTES = 15;
  const LIMITE_TOTAL_MS = 4000;

  let dj;
  let evento;
  let participantes;

  beforeAll(async () => {
    dj = await registrarUsuario(app, { role: 'DJ', prefijo: 'perf-concurr-dj' });
    const creado = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${dj.token}`)
      .send(datosEventoValido());
    evento = creado.body.event;

    participantes = await Promise.all(
      Array.from({ length: PARTICIPANTES }, (_, i) =>
        registrarUsuario(app, { role: 'PARTICIPANTE', prefijo: `perf-concurr-${i}` }),
      ),
    );
  });

  afterAll(async () => {
    const emails = [dj.email, ...participantes.map((p) => p.email)];
    await pool.query(
      `DELETE FROM users WHERE email = ANY($1::text[])`,
      [emails],
    );
    await pool.end();
  });

  test(`${PARTICIPANTES} solicitudes concurrentes se crean todas bien y sin duplicar ids`, async () => {
    const inicio = Date.now();

    const resultados = await Promise.all(
      participantes.map((p, i) =>
        request(app)
          .post(`/api/events/${evento.id}/requests`)
          .set('Authorization', `Bearer ${p.token}`)
          .send({
            itunesTrackId: 1000 + i,
            titulo: `Canción ${i}`,
            artista: 'Artista de prueba',
            montoClp: 500,
            terminosAceptados: true,
          }),
      ),
    );

    const totalMs = Date.now() - inicio;
    console.log(`[rendimiento] ${PARTICIPANTES} solicitudes concurrentes en ${totalMs}ms`);

    resultados.forEach((res) => expect(res.status).toBe(201));

    const ids = resultados.map((res) => res.body.request.id);
    expect(new Set(ids).size).toBe(PARTICIPANTES); // ningún id repetido

    const cola = await request(app)
      .get(`/api/events/${evento.id}/requests`)
      .set('Authorization', `Bearer ${dj.token}`);
    expect(cola.body.requests).toHaveLength(PARTICIPANTES);

    expect(totalMs).toBeLessThan(LIMITE_TOTAL_MS);
  });
});
