const request = require('supertest');
const { app, pool } = require('../integration/_app');

// El riesgo real no es una sola lectura lenta, es MUCHOS celulares pegándole
// al backend al mismo tiempo (ver CLAUDE.md, riesgo "Congestión de red y
// desconexión en el evento" — cientos de celulares en la misma red del
// local). Esta prueba lanza 50 requests concurrentes a `/api/health` (que
// sí toca la base de datos real, `SELECT 1`) y confirma que el pool de
// conexiones de `pg` las sirve en paralelo en vez de hacerlas esperar en
// fila una por una.
describe('Rendimiento: throughput con lecturas concurrentes', () => {
  const CONCURRENCIA = 50;
  const LIMITE_TOTAL_MS = 2000;

  afterAll(async () => {
    await pool.end();
  });

  test(`${CONCURRENCIA} requests concurrentes a /api/health responden todas 200 y rápido en conjunto`, async () => {
    const inicio = Date.now();

    const resultados = await Promise.all(
      Array.from({ length: CONCURRENCIA }, () => request(app).get('/api/health')),
    );

    const totalMs = Date.now() - inicio;
    console.log(`[rendimiento] ${CONCURRENCIA} lecturas concurrentes en ${totalMs}ms`);

    resultados.forEach((res) => {
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });
    expect(totalMs).toBeLessThan(LIMITE_TOTAL_MS);
  });
});
