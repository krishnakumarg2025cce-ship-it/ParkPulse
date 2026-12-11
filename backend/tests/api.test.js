process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';
const request = require('supertest');
const app = require('../src/app');

describe('ParkPulse API', () => {
  test('health endpoint is public', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('ok');
  });
  test('unknown route returns 404', async () => {
    const r = await request(app).get('/missing');
    expect(r.status).toBe(404);
  });
  test('health endpoint allows configured browser origin', async () => {
    process.env.CLIENT_ORIGIN = 'http://localhost:5173';
    const r = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(r.status).toBe(200);
  });
  test.each(['http://localhost:5173', 'http://localhost:5174'])('CORS preflight allows local frontend %s', async origin => {
    process.env.CLIENT_ORIGIN = 'http://localhost:5173,http://localhost:5174';
    const r = await request(app).options('/api/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(r.status).toBe(204);
    expect(r.headers['access-control-allow-origin']).toBe(origin);
    expect(r.headers['access-control-allow-credentials']).toBe('true');
  });
  test('vehicles require authentication', async () => {
    expect((await request(app).get('/api/vehicles')).status).toBe(401);
  });
  test('bookings require authentication', async () => {
    expect((await request(app).get('/api/bookings')).status).toBe(401);
  });
  test('dashboard is protected', async () => {
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
  });
  test('admin users endpoint is protected', async () => {
    expect((await request(app).get('/api/users')).status).toBe(401);
  });
  test('login rejects missing email', async () => {
    const r = await request(app).post('/api/auth/login').send({ password: 'Test!Pass123' });
    expect(r.status).toBe(400);
  });
  test('login rejects missing password', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'test@example.com' });
    expect(r.status).toBe(400);
  });
  test('registration enforces strong password', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Test', email: 'test@example.com', password: 'weak' });
    expect(r.status).toBe(400);
  });
  test('registration validates email', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Test', email: 'not-email', password: 'Strong!Pass123' });
    expect(r.status).toBe(400);
  });
  test('login safely rejects Mongo-style injection', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: 'x' });
    expect(r.status).toBe(400);
  });
  test('login safely rejects XSS-style input', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: '<script>alert(1)</script>', password: 'x' });
    expect(r.status).toBe(400);
  });
  test('oversized JSON body is rejected', async () => {
    const r = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send({ password: 'x'.repeat(2 * 1024 * 1024) });
    expect([400, 413]).toContain(r.status);
  });
  test('CORS rejects an unconfigured origin', async () => {
    process.env.CLIENT_ORIGIN = 'http://localhost:5173';
    const r = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(r.status).toBe(403);
    expect(r.body.message).toBe('Origin not allowed');
  });
});
