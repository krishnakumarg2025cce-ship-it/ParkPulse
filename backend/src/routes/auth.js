const router = require('express').Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const z = require('zod');
const User = require('../models/User');
const Session = require('../models/Session');
const ActivityLog = require('../models/ActivityLog');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 100 : 5,
  standardHeaders: true,
  legacyHeaders: false
});
const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform(v => v.toLowerCase()),
  password: z.string().min(10).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/),
  phone: z.string().trim().max(20).optional()
});
const loginSchema = z.object({ email: z.string().trim().email().transform(v => v.toLowerCase()), password: z.string().min(1) });
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional()
}).refine(value => Object.keys(value).length > 0, { message: 'Provide a name or phone number' });

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/'
};

function setSessionCookie(res, token) {
  res.cookie('token', token, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    if (await User.findOne({ email: req.body.email })) return res.status(409).json({ success: false, message: 'Email already registered' });
    const user = await User.create(req.body);
    const token = jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Session.create({ userId: user._id, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), expiresAt });
    setSessionCookie(res, token);
    await ActivityLog.create({ actorId: user._id, action: 'USER_REGISTER', ipAddress: req.ip });
    res.status(201).json({ success: true, data: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'Email already registered' });
    next(err);
  }
});

router.post('/login', loginLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email }).select('+password');
    if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'Invalid credentials' });
    if (user.lockUntil && user.lockUntil > new Date()) return res.status(423).json({ success: false, message: 'Account temporarily locked' });
    const valid = await user.comparePassword(req.body.password);
    if (!valid) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 5) user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    const token = jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Session.create({ userId: user._id, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), expiresAt });
    setSessionCookie(res, token);
    await ActivityLog.create({ actorId: user._id, action: 'USER_LOGIN', ipAddress: req.ip });
    res.json({ success: true, data: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) { next(err); }
});

router.post('/admin/login', loginLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email }).select('+password');
    if (!user || !user.isActive || user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Invalid administrator credentials' });
    }
    if (user.lockUntil && user.lockUntil > new Date()) return res.status(423).json({ success: false, message: 'Account temporarily locked' });
    const valid = await user.comparePassword(req.body.password);
    if (!valid) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 5) user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();
      return res.status(401).json({ success: false, message: 'Invalid administrator credentials' });
    }
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    const token = jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Session.create({ userId: user._id, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), expiresAt });
    setSessionCookie(res, token);
    await ActivityLog.create({ actorId: user._id, action: 'ADMIN_LOGIN', ipAddress: req.ip });
    res.json({ success: true, data: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) { next(err); }
});

router.post('/logout', authenticate, async (req, res) => {
  await Session.deleteOne({ userId: req.user._id, tokenHash: req.tokenHash });
  await ActivityLog.create({ actorId: req.user._id, action: 'USER_LOGOUT', ipAddress: req.ip });
  res.clearCookie('token', cookieOptions);
  res.json({ success: true, message: 'Logged out' });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ success: true, data: { id: req.user._id, name: req.user.name, email: req.user.email, phone: req.user.phone, role: req.user.role } });
});

router.patch('/profile', authenticate, validate(profileSchema), async (req, res, next) => {
  try {
    Object.assign(req.user, req.body);
    await req.user.save();
    res.json({ success: true, data: { id: req.user._id, name: req.user.name, email: req.user.email, phone: req.user.phone, role: req.user.role } });
  } catch (err) { next(err); }
});

module.exports = router;
