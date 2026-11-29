require('./_env');

const crearApp = require('../../src/app');
const { pool } = require('../../src/config/db');

// Stub de socket.io — los controladores llaman `req.io.to(room).emit(...)`
// para avisar en tiempo real (nueva solicitud, evento cerrado, etc.). Las
// pruebas de integración no necesitan un socket real conectado, solo que
// esa llamada no reviente.
const ioStub = { to: () => ({ emit: () => {} }) };

const app = crearApp(ioStub);

module.exports = { app, pool };
