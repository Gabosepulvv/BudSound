const request = require('supertest');
const { app, pool } = require('./_app');

// Ciclo completo de autenticación contra la base de datos real (no
// mockeada): registrar -> rechazar el mismo correo de nuevo -> loguear con
// la contraseña correcta/incorrecta -> leer el perfil con el token emitido.
describe('Integración: registro + login', () => {
  const email = `it-auth-${Date.now()}@ejemplo.com`;
  const password = 'clave12345';

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE email = $1', [email]);
    await pool.end();
  });

  test('registra una cuenta nueva y devuelve token + usuario', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email,
      password,
      role: 'PARTICIPANTE',
      nombre: 'Prueba',
      apellido: 'Integración',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe(email);
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('rechaza un segundo registro con el mismo correo (409)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email,
      password,
      role: 'PARTICIPANTE',
      nombre: 'Otra',
      apellido: 'Persona',
    });

    expect(res.status).toBe(409);
  });

  test('login con la contraseña correcta devuelve un token válido', async () => {
    const res = await request(app).post('/api/auth/login').send({ email, password });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  test('login con la contraseña incorrecta devuelve 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'una-clave-cualquiera-mala' });

    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me con el token emitido devuelve el usuario correcto', async () => {
    const login = await request(app).post('/api/auth/login').send({ email, password });
    const token = login.body.token;

    const perfil = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(perfil.status).toBe(200);
    expect(perfil.body.user.email).toBe(email);
  });
});
