process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';

jest.mock('../src/models/User', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn()
}));
jest.mock('../src/models/Session', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
  deleteOne: jest.fn()
}));
jest.mock('../src/models/Vehicle', () => ({
  findOne: jest.fn()
}));
jest.mock('../src/models/ParkingLocation', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  findByIdAndDelete: jest.fn()
}));
jest.mock('../src/models/ParkingSlot', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findById: jest.fn(),
  findByIdAndDelete: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  deleteMany: jest.fn()
}));
jest.mock('../src/models/Booking', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  create: jest.fn(),
  exists: jest.fn()
}));
jest.mock('../src/models/Notification', () => ({
  create: jest.fn()
}));
jest.mock('../src/models/ActivityLog', () => ({
  create: jest.fn()
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/User');
const Session = require('../src/models/Session');
const Vehicle = require('../src/models/Vehicle');
const Location = require('../src/models/ParkingLocation');
const Slot = require('../src/models/ParkingSlot');
const Booking = require('../src/models/Booking');
const Notification = require('../src/models/Notification');
const ActivityLog = require('../src/models/ActivityLog');

const userId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const locationId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const slotId = 'cccccccccccccccccccccccc';
const vehicleId = 'dddddddddddddddddddddddd';
const makeUser = () => ({ _id: userId, role: 'user', isActive: true });
const userCookie = () => {
  const token = jwt.sign({ sub: userId, role: 'user' }, process.env.JWT_SECRET);
  return `token=${token}`;
};
const adminCookie = () => {
  const token = jwt.sign({ sub: userId, role: 'admin' }, process.env.JWT_SECRET);
  return `token=${token}`;
};
const makeBookingPayload = () => {
  const startTime = new Date(Date.now() + 60_000);
  return {
    locationId,
    slotId,
    vehicleId,
    startTime: startTime.toISOString(),
    endTime: new Date(startTime.getTime() + 2 * 60 * 60 * 1000).toISOString()
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';
  User.findById.mockResolvedValue(makeUser());
  Session.findOne.mockResolvedValue({ userId });
  Vehicle.findOne.mockResolvedValue({ _id: vehicleId, userId });
  Location.findOne.mockResolvedValue({ _id: locationId, hourlyRate: 25, status: 'active' });
  Slot.findOne.mockResolvedValue({ _id: slotId, locationId, status: 'available', isActive: true });
  Slot.findOneAndUpdate.mockResolvedValue({ _id: slotId, status: 'occupied' });
  Slot.findByIdAndUpdate.mockResolvedValue({});
  Booking.findOne.mockResolvedValue(null);
  Booking.findById.mockResolvedValue(null);
  Booking.findOneAndUpdate.mockResolvedValue(null);
  Booking.findByIdAndUpdate.mockResolvedValue(null);
  Booking.exists.mockResolvedValue(null);
  Booking.create.mockResolvedValue({ _id: 'booking-123', status: 'confirmed' });
  Notification.create.mockResolvedValue({});
  ActivityLog.create.mockResolvedValue({});
});

describe('booking flow', () => {
  test('booking requires authentication', async () => {
    const response = await request(app).post('/api/bookings').send(makeBookingPayload());
    expect(response.status).toBe(401);
  });

  test('booking requires a vehicle owned by the signed-in user', async () => {
    Vehicle.findOne.mockResolvedValue(null);

    const response = await request(app).post('/api/bookings')
      .set('Cookie', userCookie())
      .send(makeBookingPayload());

    expect(response.status).toBe(403);
    expect(Location.findOne).not.toHaveBeenCalled();
  });

  test('booking rejects invalid time windows before database lookups', async () => {
    const payload = makeBookingPayload();
    payload.startTime = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    payload.endTime = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    const response = await request(app).post('/api/bookings')
      .set('Cookie', userCookie())
      .send(payload);

    expect(response.status).toBe(400);
    expect(Vehicle.findOne).not.toHaveBeenCalled();
  });

  test('booking rejects slots that are not available', async () => {
    Slot.findOne.mockResolvedValue({ _id: slotId, locationId, status: 'occupied', isActive: true });

    const response = await request(app).post('/api/bookings')
      .set('Cookie', userCookie())
      .send(makeBookingPayload());

    expect(response.status).toBe(409);
    expect(Booking.create).not.toHaveBeenCalled();
  });

  test('booking rejects an overlapping reservation', async () => {
    Booking.findOne.mockResolvedValue({ _id: 'existing-booking' });

    const response = await request(app).post('/api/bookings')
      .set('Cookie', userCookie())
      .send(makeBookingPayload());

    expect(response.status).toBe(409);
    expect(Slot.findOneAndUpdate).not.toHaveBeenCalled();
    expect(Booking.create).not.toHaveBeenCalled();
  });

  test('booking atomically claims the slot and calculates the two-hour amount', async () => {
    const response = await request(app).post('/api/bookings')
      .set('Cookie', userCookie())
      .send(makeBookingPayload());

    expect(response.status).toBe(201);
    expect(Slot.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: slotId, locationId, status: 'available', isActive: true },
      { $set: { status: 'occupied' } },
      { new: true }
    );
    expect(Booking.create).toHaveBeenCalledWith(expect.objectContaining({
      userId,
      locationId,
      slotId,
      vehicleId,
      totalAmount: 50,
      status: 'confirmed'
    }));
  });

  test('cancellation scopes lookup to the current user', async () => {
    const response = await request(app).patch('/api/bookings/another-users-booking/cancel')
      .set('Cookie', userCookie());

    expect(response.status).toBe(404);
    expect(Booking.findOneAndUpdate).toHaveBeenCalledWith({
      _id: 'another-users-booking',
      status: { $nin: ['cancelled', 'completed'] },
      userId
    }, { status: 'cancelled' }, { new: true });
  });

  test('cancelling an owned booking releases its slot when nothing else is active', async () => {
    Booking.findOneAndUpdate.mockResolvedValue({ _id: 'booking-123', slotId, status: 'cancelled' });

    const response = await request(app).patch('/api/bookings/booking-123/cancel')
      .set('Cookie', userCookie());

    expect(response.status).toBe(200);
    expect(Slot.findByIdAndUpdate).toHaveBeenCalledWith(slotId, { status: 'available' });
  });

  test('location deletion is blocked while active reservations exist', async () => {
    const admin = { _id: userId, role: 'admin', isActive: true };
    User.findById.mockResolvedValue(admin);
    Location.findById.mockResolvedValue({ _id: locationId, name: 'Test Location' });
    Booking.exists.mockResolvedValue({ _id: 'active-booking' });

    const response = await request(app).delete(`/api/locations/${locationId}`)
      .set('Cookie', adminCookie());

    expect(response.status).toBe(409);
    expect(Location.findByIdAndDelete).not.toHaveBeenCalled();
    expect(Slot.deleteMany).not.toHaveBeenCalled();
  });

  test('slot deletion is blocked while active reservations exist', async () => {
    const admin = { _id: userId, role: 'admin', isActive: true };
    User.findById.mockResolvedValue(admin);
    Slot.findById.mockResolvedValue({ _id: slotId, locationId });
    Booking.exists.mockResolvedValue({ _id: 'active-booking' });

    const response = await request(app).delete(`/api/slots/${slotId}`)
      .set('Cookie', adminCookie());

    expect(response.status).toBe(409);
    expect(Slot.findByIdAndDelete).not.toHaveBeenCalled();
  });

  test('a reserved slot cannot be marked available', async () => {
    const admin = { _id: userId, role: 'admin', isActive: true };
    User.findById.mockResolvedValue(admin);
    Slot.findById.mockResolvedValue({ _id: slotId, locationId, status: 'occupied' });
    Booking.exists.mockResolvedValue({ _id: 'active-booking' });

    const response = await request(app).put(`/api/slots/${slotId}`)
      .set('Cookie', adminCookie())
      .send({
        locationId,
        slotNumber: 'A-01',
        slotType: 'car',
        status: 'available'
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toContain('reserved slot');
    expect(Slot.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  test('an available slot can still be changed to maintenance', async () => {
    const admin = { _id: userId, role: 'admin', isActive: true };
    User.findById.mockResolvedValue(admin);
    Slot.findById.mockResolvedValue({ _id: slotId, locationId, status: 'available' });
    Booking.exists.mockResolvedValue(null);
    Slot.findByIdAndUpdate.mockResolvedValue({ _id: slotId, locationId, status: 'maintenance' });

    const response = await request(app).put(`/api/slots/${slotId}`)
      .set('Cookie', adminCookie())
      .send({
        locationId,
        slotNumber: 'A-01',
        slotType: 'car',
        status: 'maintenance'
      });

    expect(response.status).toBe(200);
    expect(Slot.findByIdAndUpdate).toHaveBeenCalled();
  });

  test('invalid reservation status transitions are rejected', async () => {
    const admin = { _id: userId, role: 'admin', isActive: true };
    User.findById.mockResolvedValue(admin);
    Booking.findById.mockResolvedValue({
      _id: 'booking-123',
      slotId,
      userId,
      status: 'completed'
    });

    const response = await request(app).patch('/api/bookings/booking-123/status')
      .set('Cookie', adminCookie())
      .send({ status: 'confirmed' });

    expect(response.status).toBe(409);
    expect(Booking.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});
