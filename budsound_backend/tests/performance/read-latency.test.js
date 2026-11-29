const request = require('supertest');
const { app, pool } = require('../integration/_app');
const { registrarUsuario, datosEventoValido } = require('../integration/_fixtures');

// `GET /api/events/code/:code` es de los endpoints más golpeados durante un
// evento en vivo: la app lo llama cada vez que "Inicio" se revalida (ver
// CLAUDE.md) y cada vez que alguien escanea un QR. Mide la latencia de 50
// lecturas secuenciales contra la base de datos real — nada mockeado salvo
// Deezer, que no participa en esta ruta.
describe('Rendimiento: lectura de evento por código', () => {
  let dj;
  let evento;
  const REPETICIONES = 50;
  // Umbrales generosos a propósito: esto corre en Postgres local (Docker),
  // no en la red de producción — el objetivo es detectar una regresión
  // grosera (ej. un N+1 nuevo), no cronometrar al milisegundo.
  const LIMITE_PROMEDIO_MS = 150;
  const LIMITE_P95_MS = 300;

  beforeAll(async () => {
    dj = await registrarUsuario(app, { role: 'DJ', prefijo: 'perf-lectura' });
    const creado = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${dj.token}`)
      .send(datosEventoValido());
    evento = creado.body.event;
  });

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE email = $1', [dj.email]);
    await pool.end();
  });

  test(`${REPETICIONES} lecturas secuenciales se mantienen dentro de un tiempo razonable`, async () => {
    const tiempos = [];

    for (let i = 0; i < REPETICIONES; i += 1) {
      const inicio = Date.now();
      // eslint-disable-next-line no-await-in-loop
      const res = await request(app)
        .get(`/api/events/code/${evento.code}`)
        .set('Authorization', `Bearer ${dj.token}`);
      tiempos.push(Date.now() - inicio);
      expect(res.status).toBe(200);
    }

    tiempos.sort((a, b) => a - b);
    const promedio = tiempos.reduce((suma, t) => suma + t, 0) / tiempos.length;
    const p95 = tiempos[Math.floor(tiempos.length * 0.95) - 1];

    console.log(
      `[rendimiento] lectura por código — promedio: ${promedio.toFixed(1)}ms, p95: ${p95}ms, máx: ${tiempos[tiempos.length - 1]}ms`,
    );

    expect(promedio).toBeLessThan(LIMITE_PROMEDIO_MS);
    expect(p95).toBeLessThan(LIMITE_P95_MS);
  });
});
