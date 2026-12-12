require('dotenv').config();
const connectDB = require('./config/db');
const mongoose = require('mongoose');
const User = require('./models/User');

async function createAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const strongPassword = password && password.length >= 10 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password);
  if (!email || !strongPassword) {
    throw new Error('Set ADMIN_EMAIL and a strong ADMIN_PASSWORD in the backend environment');
  }

  await connectDB();
  try {
    if (await User.exists({ email })) {
      throw new Error('That email already exists; no account was changed');
    }
    await User.create({ name: 'ParkPulse Admin', email, password, role: 'admin' });
    console.log('Admin account created. Remove ADMIN_PASSWORD from the environment after this one-time command.');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  createAdmin().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = createAdmin;
