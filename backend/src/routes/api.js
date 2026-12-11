const router = require('express').Router();
const z = require('zod');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const audit = require('../utils/audit');
const Location = require('../models/ParkingLocation');
const Slot = require('../models/ParkingSlot');
const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');

const locationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(100),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  totalSlots: z.number().int().min(0),
  hourlyRate: z.number().min(0),
  status: z.enum(['active', 'inactive']).optional()
});

router.get('/locations', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
    const filter = { status: 'active' };
    if (req.query.city) filter.city = new RegExp(String(req.query.city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [items, total] = await Promise.all([Location.find(filter).skip((page - 1) * limit).limit(limit).sort({ createdAt: -1 }), Location.countDocuments(filter)]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) { next(err); }
});
router.get('/locations/:id', async (req, res, next) => {
  try { const item = await Location.findOne({ _id: req.params.id, status: 'active' }); if (!item) return res.status(404).json({ success: false, message: 'Location not found' }); res.json({ success: true, data: item }); }
  catch (err) { next(err); }
});

router.get('/slots', async (req, res, next) => {
  try {
    const filter = { isActive: true };
    if (req.query.locationId) filter.locationId = req.query.locationId;
    const items = await Slot.find(filter).populate('locationId', 'name city');
    res.json({ success: true, data: items });
  } catch (err) { next(err); }
});

router.use(authenticate);

router.get('/admin/locations', authorize('admin'), async (req, res, next) => {
  try {
    const items = await Location.find().sort({ createdAt: -1 });
    res.json({ success: true, data: items });
  } catch (err) { next(err); }
});
router.post('/locations', authorize('admin'), validate(locationSchema), async (req, res, next) => {
  try { const item = await Location.create({ ...req.body, createdBy: req.user._id }); await audit(req, 'LOCATION_CREATE', 'ParkingLocation', item._id, { name: item.name }); res.status(201).json({ success: true, data: item }); }
  catch (err) { next(err); }
});
router.put('/locations/:id', authorize('admin'), validate(locationSchema), async (req, res, next) => {
  try { const item = await Location.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); if (!item) return res.status(404).json({ success: false, message: 'Location not found' }); await audit(req, 'LOCATION_UPDATE', 'ParkingLocation', item._id); res.json({ success: true, data: item }); } catch (err) { next(err); }
});
router.patch('/locations/:id/status', authorize('admin'), validate(z.object({ status: z.enum(['active', 'inactive']) })), async (req, res, next) => {
  try {
    const item = await Location.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: 'Location not found' });
    await audit(req, 'LOCATION_STATUS_UPDATE', 'ParkingLocation', item._id, { status: item.status });
    res.json({ success: true, data: item });
  } catch (err) { next(err); }
});
router.delete('/locations/:id', authorize('admin'), async (req, res, next) => {
  try { const item = await Location.findByIdAndDelete(req.params.id); if (!item) return res.status(404).json({ success: false, message: 'Location not found' }); await Slot.deleteMany({ locationId: item._id }); await audit(req, 'LOCATION_DELETE', 'ParkingLocation', item._id); res.json({ success: true, message: 'Location deleted' }); } catch (err) { next(err); }
});

const slotSchema = z.object({
  locationId: z.string().regex(/^[a-f\d]{24}$/i),
  slotNumber: z.string().trim().min(1).max(20),
  slotType: z.enum(['car', 'bike', 'ev']).default('car'),
  status: z.enum(['available', 'occupied', 'maintenance']).optional()
});
router.post('/slots', authorize('admin'), validate(slotSchema), async (req, res, next) => {
  try {
    const location = await Location.findById(req.body.locationId);
    if (!location) return res.status(404).json({ success: false, message: 'Location not found' });
    const existingCount = await Slot.countDocuments({ locationId: location._id });
    if (existingCount >= location.totalSlots) return res.status(409).json({ success: false, message: 'This location has reached its planned space count' });
    const item = await Slot.create(req.body);
    await audit(req, 'SLOT_CREATE', 'ParkingSlot', item._id);
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'That slot number already exists at this location' });
    next(err);
  }
});
router.put('/slots/:id', authorize('admin'), validate(slotSchema), async (req, res, next) => {
  try { const item = await Slot.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); if (!item) return res.status(404).json({ success: false, message: 'Slot not found' }); await audit(req, 'SLOT_UPDATE', 'ParkingSlot', item._id); res.json({ success: true, data: item }); } catch (err) { next(err); }
});
router.delete('/slots/:id', authorize('admin'), async (req, res, next) => {
  try { const item = await Slot.findByIdAndDelete(req.params.id); if (!item) return res.status(404).json({ success: false, message: 'Slot not found' }); await audit(req, 'SLOT_DELETE', 'ParkingSlot', item._id); res.json({ success: true, message: 'Slot deleted' }); } catch (err) { next(err); }
});

const vehicleSchema = z.object({
  plateNumber: z.string().trim().min(2).max(20),
  vehicleType: z.enum(['car', 'bike', 'ev']),
  make: z.string().trim().max(50).optional(),
  model: z.string().trim().max(50).optional(),
  color: z.string().trim().max(30).optional()
});
router.get('/vehicles', async (req, res, next) => {
  try { const items = await Vehicle.find({ userId: req.user._id }); res.json({ success: true, data: items }); } catch (err) { next(err); }
});
router.post('/vehicles', validate(vehicleSchema), async (req, res, next) => {
  try { const item = await Vehicle.create({ ...req.body, userId: req.user._id }); res.status(201).json({ success: true, data: item }); } catch (err) { next(err); }
});
router.delete('/vehicles/:id', async (req, res, next) => {
  try {
    const item = await Vehicle.findOne({ _id: req.params.id, userId: req.user._id });
    if (!item) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    if (await Booking.exists({ vehicleId: item._id, status: { $nin: ['cancelled', 'completed'] } })) {
      return res.status(409).json({ success: false, message: 'Cancel or complete this vehicle active bookings before deleting it' });
    }
    await item.deleteOne();
    res.json({ success: true, message: 'Vehicle deleted' });
  } catch (err) { next(err); }
});

const bookingSchema = z.object({
  locationId: z.string().regex(/^[a-f\d]{24}$/i),
  slotId: z.string().regex(/^[a-f\d]{24}$/i),
  vehicleId: z.string().regex(/^[a-f\d]{24}$/i),
  startTime: z.coerce.date(),
  endTime: z.coerce.date()
})
  .refine(v => v.endTime > v.startTime, { message: 'End time must be after start time', path: ['endTime'] })
  .refine(v => v.startTime.getTime() >= Date.now() - 60_000, { message: 'Booking must start in the future', path: ['startTime'] })
  .refine(v => v.endTime.getTime() - v.startTime.getTime() <= 24 * 60 * 60 * 1000, { message: 'Booking cannot exceed 24 hours', path: ['endTime'] });
router.get('/bookings', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
    const items = await Booking.find(filter).populate('locationId slotId vehicleId userId', 'name slotNumber plateNumber name email').sort({ createdAt: -1 });
    res.json({ success: true, data: items });
  } catch (err) { next(err); }
});
router.post('/bookings', validate(bookingSchema), async (req, res, next) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.body.vehicleId, userId: req.user._id });
    if (!vehicle) return res.status(403).json({ success: false, message: 'Vehicle does not belong to you' });
    const location = await Location.findOne({ _id: req.body.locationId, status: 'active' });
    if (!location) return res.status(404).json({ success: false, message: 'Active location not found' });
    const slot = await Slot.findOne({ _id: req.body.slotId, locationId: location._id, isActive: true });
    if (!slot) return res.status(404).json({ success: false, message: 'Slot not found at this location' });
    if (slot.status !== 'available') return res.status(409).json({ success: false, message: 'Slot is not available' });
    const conflict = await Booking.findOne({
      slotId: slot._id,
      status: { $nin: ['cancelled', 'completed'] },
      startTime: { $lt: req.body.endTime },
      endTime: { $gt: req.body.startTime }
    });
    if (conflict) return res.status(409).json({ success: false, message: 'Slot is already booked for this time' });
    const claimedSlot = await Slot.findOneAndUpdate(
      { _id: slot._id, locationId: location._id, status: 'available', isActive: true },
      { $set: { status: 'occupied' } },
      { new: true }
    );
    if (!claimedSlot) return res.status(409).json({ success: false, message: 'Slot is no longer available' });
    const hours = Math.max(1, Math.ceil((req.body.endTime - req.body.startTime) / 3600000));
    let item;
    try {
      item = await Booking.create({ ...req.body, userId: req.user._id, totalAmount: hours * location.hourlyRate, status: 'confirmed' });
    } catch (err) {
      await Slot.findOneAndUpdate({ _id: slot._id, status: 'occupied' }, { $set: { status: 'available' } });
      throw err;
    }
    await Notification.create({ userId: req.user._id, title: 'Booking confirmed', message: `Booking ${item._id} was confirmed`, type: 'booking' });
    await audit(req, 'BOOKING_CREATE', 'Booking', item._id);
    res.status(201).json({ success: true, data: item });
  } catch (err) { next(err); }
});
router.patch('/bookings/:id/status', authorize('admin'), async (req, res, next) => {
  try {
    if (!['pending', 'confirmed', 'active', 'completed', 'cancelled'].includes(req.body.status)) return res.status(400).json({ success: false, message: 'Invalid booking status' });
    const item = await Booking.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Booking not found' });
    const otherActiveBooking = await Booking.exists({ slotId: item.slotId, _id: { $ne: item._id }, status: { $nin: ['cancelled', 'completed'] } });
    await Slot.findByIdAndUpdate(item.slotId, { status: ['cancelled', 'completed'].includes(req.body.status) && !otherActiveBooking ? 'available' : 'occupied' });
    await Notification.create({ userId: item.userId, title: 'Booking updated', message: `Booking status changed to ${item.status}`, type: 'booking' });
    await audit(req, 'BOOKING_STATUS_UPDATE', 'Booking', item._id, { status: item.status });
    res.json({ success: true, data: item });
  } catch (err) { next(err); }
});
router.patch('/bookings/:id/cancel', async (req, res, next) => {
  try {
    const filter = {
      _id: req.params.id,
      status: { $nin: ['cancelled', 'completed'] },
      ...(req.user.role === 'admin' ? {} : { userId: req.user._id })
    };
    const item = await Booking.findOneAndUpdate(filter, { status: 'cancelled' }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Booking not found' });
    const otherActiveBooking = await Booking.exists({ slotId: item.slotId, _id: { $ne: item._id }, status: { $nin: ['cancelled', 'completed'] } });
    if (!otherActiveBooking) await Slot.findByIdAndUpdate(item.slotId, { status: 'available' });
    await audit(req, 'BOOKING_CANCEL', 'Booking', item._id);
    res.json({ success: true, data: item });
  } catch (err) { next(err); }
});

router.get('/users', authorize('admin'), async (req, res, next) => {
  try { const items = await User.find().select('-password').sort({ createdAt: -1 }); res.json({ success: true, data: items }); } catch (err) { next(err); }
});
router.patch('/users/:id/status', authorize('admin'), async (req, res, next) => {
  try { if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ success: false, message: 'isActive must be boolean' }); const item = await User.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive }, { new: true }).select('-password'); if (!item) return res.status(404).json({ success: false, message: 'User not found' }); await audit(req, 'USER_STATUS_UPDATE', 'User', item._id); res.json({ success: true, data: item }); } catch (err) { next(err); }
});

router.get('/dashboard', authorize('admin'), async (req, res, next) => {
  try {
    const [locations, slots, users, bookings] = await Promise.all([
      Location.countDocuments(), Slot.countDocuments(), User.countDocuments(), Booking.countDocuments()
    ]);
    const availableSlots = await Slot.countDocuments({ status: 'available' });
    res.json({ success: true, data: { locations, slots, users, bookings, availableSlots } });
  } catch (err) { next(err); }
});
router.get('/logs', authorize('admin'), async (req, res, next) => {
  try { const items = await ActivityLog.find().populate('actorId', 'name email').sort({ createdAt: -1 }).limit(200); res.json({ success: true, data: items }); } catch (err) { next(err); }
});
router.get('/notifications', async (req, res, next) => {
  try { const items = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50); res.json({ success: true, data: items }); } catch (err) { next(err); }
});

module.exports = router;
