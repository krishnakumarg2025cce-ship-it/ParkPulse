process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User', () => ({
  exists: jest.fn(),
  create: jest.fn()
}));
jest.mock('mongoose', () => ({
  disconnect: jest.fn()
}));

const connectDB = require('../src/config/db');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const createAdmin = require('../src/create-admin');

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  mongoose.disconnect.mockResolvedValue(undefined);
});

describe('one-time admin initialization', () => {
  test('requires admin email and a strong password', async () => {
    await expect(createAdmin()).rejects.toThrow('Set ADMIN_EMAIL');
    expect(connectDB).not.toHaveBeenCalled();
  });

  test('rejects a weak password', async () => {
    process.env.ADMIN_EMAIL = 'admin@example.com';
    process.env.ADMIN_PASSWORD = 'weak';

    await expect(createAdmin()).rejects.toThrow('Set ADMIN_EMAIL');
    expect(User.exists).not.toHaveBeenCalled();
  });

  test('creates an admin once and disconnects', async () => {
    process.env.ADMIN_EMAIL = '  ADMIN@Example.COM  ';
    process.env.ADMIN_PASSWORD = 'Strong!Admin123';
    connectDB.mockResolvedValue(undefined);
    User.exists.mockResolvedValue(null);
    User.create.mockResolvedValue({ _id: 'admin-123' });

    await createAdmin();

    expect(User.exists).toHaveBeenCalledWith({ email: 'admin@example.com' });
    expect(User.create).toHaveBeenCalledWith({
      name: 'ParkPulse Admin',
      email: 'admin@example.com',
      password: 'Strong!Admin123',
      role: 'admin'
    });
    expect(mongoose.disconnect).toHaveBeenCalledTimes(1);
  });

  test('never overwrites an existing account', async () => {
    process.env.ADMIN_EMAIL = 'existing@example.com';
    process.env.ADMIN_PASSWORD = 'Strong!Admin123';
    connectDB.mockResolvedValue(undefined);
    User.exists.mockResolvedValue({ _id: 'existing-user' });

    await expect(createAdmin()).rejects.toThrow('That email already exists');
    expect(User.create).not.toHaveBeenCalled();
    expect(mongoose.disconnect).toHaveBeenCalledTimes(1);
  });
});
