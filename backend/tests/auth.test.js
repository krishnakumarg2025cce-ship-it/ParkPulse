process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';

jest.mock('../src/models/User', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  find: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn()
}));
jest.mock('../src/models/Session', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
  deleteOne: jest.fn()
}));
jest.mock('../src/models/ActivityLog', () => ({
  create: jest.fn()
}));

const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Session = require('../src/models/Session');
const ActivityLog = require('../src/models/ActivityLog');
const jwt = require('jsonwebtoken');

const makeUser = () => ({
  _id: 'user-123',
  name: 'Test Member',
  email: 'member@example.com',
  phone: '',
  role: 'user',
  isActive: true,
  failedLoginAttempts: 0,
  lockUntil: null,
  save: jest.fn().mockResolvedValue(undefined),
  comparePassword: jest.fn().mockResolvedValue(true)
});

beforeEach(() => {
  jest.clearAllMocks();
  process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';
  Session.create.mockResolvedValue({});
  Session.findOne.mockResolvedValue({ userId: 'user-123' });
  Session.deleteOne.mockResolvedValue({ deletedCount: 1 });
  ActivityLog.create.mockResolvedValue({});
});

describe('authentication flow', () => {
  test('registration creates a session cookie and protected profile works until logout', async () => {
    const user = makeUser();
    User.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue(user);
    User.findById.mockResolvedValue(user);

    const registration = await request(app).post('/api/auth/register').send({
      name: user.name,
      email: user.email,
      password: 'Strong!Pass123'
    });

    expect(registration.status).toBe(201);
    expect(registration.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(Session.create).toHaveBeenCalledTimes(1);

    const cookie = registration.headers['set-cookie'][0].split(';')[0];
    const profile = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(profile.status).toBe(200);
    expect(profile.body.data.email).toBe(user.email);

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(logout.status).toBe(200);
    expect(Session.deleteOne).toHaveBeenCalledWith({
      userId: user._id,
      tokenHash: expect.any(String)
    });

    Session.findOne.mockResolvedValue(null);
    const protectedAfterLogout = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(protectedAfterLogout.status).toBe(401);
  });

  test('login normalizes email and creates a session cookie', async () => {
    const user = makeUser();
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    const response = await request(app).post('/api/auth/login').send({
      email: 'MEMBER@EXAMPLE.COM',
      password: 'Strong!Pass123'
    });

    expect(response.status).toBe(200);
    expect(User.findOne).toHaveBeenCalledWith({ email: 'member@example.com' });
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(Session.create).toHaveBeenCalledTimes(1);
  });

  test('admin login accepts a stored administrator', async () => {
    const user = makeUser();
    user.role = 'admin';
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    const response = await request(app).post('/api/auth/admin/login').send({
      email: 'ADMIN@EXAMPLE.COM',
      password: 'Strong!Pass123'
    });

    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe('admin');
    expect(User.findOne).toHaveBeenCalledWith({ email: 'admin@example.com' });
    expect(ActivityLog.create).toHaveBeenCalledWith(expect.objectContaining({ action: 'ADMIN_LOGIN' }));
  });

  test('admin login rejects a normal user account', async () => {
    const user = makeUser();
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    const response = await request(app).post('/api/auth/admin/login').send({
      email: 'member@example.com',
      password: 'Strong!Pass123'
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid administrator credentials');
    expect(Session.create).not.toHaveBeenCalled();
  });

  test('duplicate registration does not create another user', async () => {
    User.findOne.mockResolvedValue({ email: 'member@example.com' });

    const response = await request(app).post('/api/auth/register').send({
      name: 'Test Member',
      email: 'member@example.com',
      password: 'Strong!Pass123'
    });

    expect(response.status).toBe(409);
    expect(User.create).not.toHaveBeenCalled();
  });

  test('invalid credentials are rejected', async () => {
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });

    const response = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'Strong!Pass123'
    });

    expect(response.status).toBe(401);
  });

  test('profile can be updated by its owner', async () => {
    const user = makeUser();
    User.findById.mockResolvedValue(user);
    const token = jwt.sign({ sub: user._id, role: user.role }, process.env.JWT_SECRET);

    const response = await request(app).patch('/api/auth/profile')
      .set('Cookie', `token=${token}`)
      .send({ name: 'Updated Member', phone: '5550100' });

    expect(response.status).toBe(200);
    expect(user.name).toBe('Updated Member');
    expect(user.phone).toBe('5550100');
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  test('normal users cannot access admin APIs', async () => {
    const user = makeUser();
    User.findById.mockResolvedValue(user);
    const token = jwt.sign({ sub: user._id, role: user.role }, process.env.JWT_SECRET);

    const response = await request(app).get('/api/users').set('Cookie', `token=${token}`);

    expect(response.status).toBe(403);
  });

  test('admin login rejects invalid passwords', async () => {
    const user = makeUser();
    user.role = 'admin';
    user.comparePassword.mockResolvedValue(false);
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    const response = await request(app).post('/api/auth/admin/login').send({
      email: 'admin@example.com',
      password: 'WrongPassword123!'
    });

    expect(response.status).toBe(401);
    expect(user.failedLoginAttempts).toBe(1);
    expect(user.save).toHaveBeenCalledTimes(1);
    expect(Session.create).not.toHaveBeenCalled();
  });

  test('admin login rejects inactive administrators', async () => {
    const user = makeUser();
    user.role = 'admin';
    user.isActive = false;
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    const response = await request(app).post('/api/auth/admin/login').send({
      email: 'admin@example.com',
      password: 'Strong!Pass123'
    });

    expect(response.status).toBe(401);
    expect(Session.create).not.toHaveBeenCalled();
  });

  test('stored admin role can access admin APIs despite a mismatched JWT role', async () => {
    const user = makeUser();
    user.role = 'admin';
    User.findById.mockResolvedValue(user);
    User.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([user])
          })
        })
      })
    });
    User.countDocuments.mockResolvedValue(1);
    const token = jwt.sign({ sub: user._id, role: 'user' }, process.env.JWT_SECRET);

    const response = await request(app).get('/api/users').set('Cookie', `token=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });

  test('administrators cannot disable their own account', async () => {
    const admin = makeUser();
    admin.role = 'admin';
    User.findById.mockResolvedValue(admin);
    const token = jwt.sign({ sub: admin._id, role: 'admin' }, process.env.JWT_SECRET);

    const response = await request(app).patch(`/api/users/${admin._id}/status`)
      .set('Cookie', `token=${token}`)
      .send({ isActive: false });

    expect(response.status).toBe(409);
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  test('invalid JWT cookies are rejected', async () => {
    const response = await request(app).get('/api/auth/me').set('Cookie', 'token=invalid-token');

    expect(response.status).toBe(401);
    expect(User.findById).not.toHaveBeenCalled();
  });
});
