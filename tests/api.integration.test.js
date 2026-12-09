const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

let serverProcess;
let baseUrl;
let tempDir;

async function getFreePort() {
  return await new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const port = socket.address().port;
      socket.close(() => resolve(port));
    });
  });
}

async function waitForServer() {
  const deadline = Date.now() + 20000;
  let lastError;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) throw new Error(`Server exited with code ${serverProcess.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/`);
      if (response.ok) return;
    } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Server did not start: ${lastError?.message || 'timeout'}`);
}

async function login(loginName, password) {
  const response = await fetch(`${baseUrl}/auth`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login: loginName, password })
  });
  const cookie = response.headers.get('set-cookie')?.match(/token=([^;]+)/)?.[1];
  return { response, cookie: cookie ? `token=${cookie}` : '' };
}

async function api(url, options = {}, cookie = '') {
  const headers = { ...(options.headers || {}) };
  if (cookie) headers.cookie = cookie;
  if (options.body && !headers['content-type']) headers['content-type'] = 'application/json';
  return fetch(`${baseUrl}${url}`, { ...options, headers });
}

test.before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hotel-app-tests-'));
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, ['app.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DB_PATH: path.join(tempDir, 'test.sqlite'), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  serverProcess.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  serverProcess.stderr.on('data', (chunk) => { logs += chunk.toString(); });
  serverProcess.on('exit', (code) => { if (code && code !== 0) process.stderr.write(`Test server output:\n${logs}\n`); });
  await waitForServer();
});

test.after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill('SIGTERM');
    await new Promise((resolve) => serverProcess.once('exit', resolve));
  }
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

test('API + SQLite integration: auth, roles, services, bookings and reviews', async () => {
  const health = await api('/');
  assert.equal(health.status, 200);
  assert.match((await health.json()).message, /API сервера работает/);

  const noSession = await api('/user/me');
  assert.equal(noSession.status, 401);

  const invalidLogin = await login('admin', 'wrong-password');
  assert.equal(invalidLogin.response.status, 401);

  const workerSession = await login('worker', 'worker');
  assert.equal(workerSession.response.status, 200);
  const workerBookings = await api('/usersservice/all', {}, workerSession.cookie);
  assert.equal(workerBookings.status, 200);
  const workerCreate = await api('/service', {
    method: 'POST', body: JSON.stringify({ services: 'Запрещённая услуга', price: 100, duration: 30 })
  }, workerSession.cookie);
  assert.equal(workerCreate.status, 403);

  const adminSession = await login('admin', 'admin');
  assert.equal(adminSession.response.status, 200);
  assert.ok(adminSession.cookie);
  const adminMe = await api('/user/me', {}, adminSession.cookie);
  assert.equal(adminMe.status, 200);
  assert.equal((await adminMe.json()).role, 'admin');

  const unauthorizedCreate = await api('/service', {
    method: 'POST', body: JSON.stringify({ services: 'Тест', price: 100, duration: 30 })
  });
  assert.equal(unauthorizedCreate.status, 401);

  const createService = await api('/service', {
    method: 'POST', body: JSON.stringify({ services: 'Тестовая услуга', price: 750, duration: 30 })
  }, adminSession.cookie);
  assert.equal(createService.status, 201);
  const createdService = await createService.json();
  assert.equal(createdService.services, 'Тестовая услуга');
  assert.equal(createdService.duration, 30);

  const invalidRegistration = await api('/user', {
    method: 'POST', body: JSON.stringify({ login: 'ab', password: '123', name: 'Тест', surname: 'Тестов', contact: 'test@example.local' })
  });
  assert.equal(invalidRegistration.status, 400);

  const registration = await api('/user', {
    method: 'POST', body: JSON.stringify({ login: 'integration-client', password: 'client-pass-123', name: 'Иван', surname: 'Тестовый', roomNumber: 404, contact: 'integration@example.local', role: 'admin' })
  });
  assert.equal(registration.status, 201);
  const client = await registration.json();
  assert.equal(client.role, 'user', 'public registration must not grant an elevated role');

  const clientSession = await login('integration-client', 'client-pass-123');
  assert.equal(clientSession.response.status, 200);
  const forbiddenUsers = await api('/user', {}, clientSession.cookie);
  assert.equal(forbiddenUsers.status, 403);

  const servicesResponse = await api('/service');
  assert.equal(servicesResponse.status, 200);
  const services = await servicesResponse.json();
  assert.ok(services.some((service) => service.id === createdService.id));

  const badDate = await api('/usersservice', {
    method: 'POST', body: JSON.stringify({ serviceId: createdService.id, date: '2099-02-31', servingTime: '11:00' })
  }, clientSession.cookie);
  assert.equal(badDate.status, 400);

  const bookingDate = '2099-12-10';
  const booking = await api('/usersservice', {
    method: 'POST', body: JSON.stringify({ serviceId: createdService.id, date: bookingDate, servingTime: '11:00' })
  }, clientSession.cookie);
  assert.equal(booking.status, 201);

  const overlappingBooking = await api('/usersservice', {
    method: 'POST', body: JSON.stringify({ serviceId: createdService.id, date: bookingDate, servingTime: '11:15' })
  }, clientSession.cookie);
  assert.equal(overlappingBooking.status, 409);

  const completeBooking = await api(`/usersservice/complete/${client.id}/${createdService.id}/${bookingDate}/11:00`, {
    method: 'PUT'
  }, adminSession.cookie);
  assert.equal(completeBooking.status, 200);

  const reviewBeforeCompletion = await api(`/reviews/${createdService.id}`, {
    method: 'POST', body: JSON.stringify({ rating: 5, comment: 'Слишком рано' })
  }, clientSession.cookie);
  assert.equal(reviewBeforeCompletion.status, 403);

  const invalidReview = await api(`/reviews/${createdService.id}`, {
    method: 'POST', body: JSON.stringify({ rating: 7, comment: 'Некорректная оценка' })
  }, clientSession.cookie);
  assert.equal(invalidReview.status, 400);

  const review = await api(`/reviews/${createdService.id}`, {
    method: 'POST', body: JSON.stringify({ rating: 5, comment: 'Отличная тестовая услуга' })
  }, clientSession.cookie);
  assert.equal(review.status, 201);
  const reviewData = await review.json();
  assert.equal(reviewData.rating, 5);

  const duplicateReview = await api(`/reviews/${createdService.id}`, {
    method: 'POST', body: JSON.stringify({ rating: 4, comment: 'Повторный отзыв' })
  }, clientSession.cookie);
  assert.equal(duplicateReview.status, 409);

  const reviewsResponse = await api(`/reviews/${createdService.id}`);
  assert.equal(reviewsResponse.status, 200);
  assert.equal((await reviewsResponse.json()).length, 1);

  const logout = await api('/auth', { method: 'DELETE' }, clientSession.cookie);
  assert.equal(logout.status, 200);
  const afterLogout = await api('/user/me', {}, clientSession.cookie);
  assert.equal(afterLogout.status, 401);
});
