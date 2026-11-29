const request = require('supertest');
const { app, pool } = require('../integration/_app');
const { registrarUsuario } = require('../integration/_fixtures');

// `GET /api/events/stats/mine` (Perfil → "Estadísticas y eventos pasados")
// hace un JOIN con SUM/COUNT sobre TODO el historial del DJ — mismo query
// que se arregló hoy (ver event.model.js, cast ::int porque pg devolvía
// BIGINT como string). Esta prueba siembra un historial moderado (30
// eventos cerrados, 150 solicitudes aceptadas con su transacción aprobada)
// directo por SQL —no por la API, para que sembrar los datos no sea en sí
// mismo la parte lenta— y mide cuánto tarda esa consulta agregada.
describe('Rendimiento: estadísticas acumuladas del DJ (historial moderado)', () => {
  const EVENTOS = 30;
  const SOLICITUDES_POR_EVENTO = 5;
  const LIMITE_MS = 500;

  let dj;
  let participante;

  beforeAll(async () => {
    dj = await registrarUsuario(app, { role: 'DJ', prefijo: 'perf-stats-dj' });
    participante = await registrarUsuario(app, { role: 'PARTICIPANTE', prefijo: 'perf-stats-part' });

    for (let i = 0; i < EVENTOS; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const { rows } = await pool.query(
        `INSERT INTO events (dj_id, code, nombre, generos, status)
         VALUES ($1, $2, $3, $4, 'CERRADO') RETURNING id`,
        [dj.user.id, `PERFST${i}`, `Evento de prueba ${i}`, ['Variado']],
      );
      const eventId = rows[0].id;

      for (let j = 0; j < SOLICITUDES_POR_EVENTO; j += 1) {
        // eslint-disable-next-line no-await-in-loop
        const { rows: reqRows } = await pool.query(
          `INSERT INTO song_requests
             (event_id, participante_id, itunes_track_id, titulo, artista, monto_clp, terminos_aceptados, status)
           VALUES ($1, $2, $3, $4, $5, 1000, true, 'ACEPTADA') RETURNING id`,
          [eventId, participante.user.id, 2000 + j, `Canción ${j}`, 'Artista'],
        );
        const requestId = reqRows[0].id;

        // eslint-disable-next-line no-await-in-loop
        await pool.query(
          `INSERT INTO transactions (request_id, monto_bruto_clp, comision_clp, monto_neto_clp, status)
           VALUES ($1, 1000, 180, 820, 'APROBADA')`,
          [requestId],
        );
      }
    }
  });

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE email IN ($1, $2)', [dj.email, participante.email]);
    await pool.end();
  });

  test(`la consulta agregada sobre ${EVENTOS} eventos / ${EVENTOS * SOLICITUDES_POR_EVENTO} solicitudes responde rápido y con los números correctos`, async () => {
    const inicio = Date.now();
    const res = await request(app)
      .get('/api/events/stats/mine')
      .set('Authorization', `Bearer ${dj.token}`);
    const ms = Date.now() - inicio;

    console.log(`[rendimiento] stats/mine sobre ${EVENTOS * SOLICITUDES_POR_EVENTO} solicitudes: ${ms}ms`);

    expect(res.status).toBe(200);
    expect(res.body.resumen.eventos_totales).toBe(EVENTOS);
    expect(res.body.resumen.solicitudes_aceptadas).toBe(EVENTOS * SOLICITUDES_POR_EVENTO);
    expect(res.body.resumen.recaudacion_neta_clp).toBe(EVENTOS * SOLICITUDES_POR_EVENTO * 820);
    // Los 3 campos numéricos ya deben venir como `number` de verdad (ver el
    // fix de BIGINT-como-string de hoy), no como string.
    expect(typeof res.body.resumen.recaudacion_neta_clp).toBe('number');

    expect(ms).toBeLessThan(LIMITE_MS);
  });
});
