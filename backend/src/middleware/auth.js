const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');

const authenticate = async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) return res.status(401).json({ success: false, message: 'Authentication required' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Invalid or expired session' });
    }
    return next(err);
  }

  try {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const [user, session] = await Promise.all([
      User.findById(payload.sub),
      Session.findOne({ userId: payload.sub, tokenHash, expiresAt: { $gt: new Date() } })
    ]);
    if (!user || !user.isActive || !session) return res.status(401).json({ success: false, message: 'Invalid session' });
    req.user = user;
    req.tokenHash = tokenHash;
    next();
  } catch (err) {
    next(err);
  }
};

const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ success: false, message: 'Forbidden' });

module.exports = { authenticate, authorize };
