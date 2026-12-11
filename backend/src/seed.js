require('dotenv').config();
const connectDB = require('./config/db');
const mongoose = require('mongoose');
const User = require('./models/User');
const Location = require('./models/ParkingLocation');
const Slot = require('./models/ParkingSlot');

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The seed script is for development only');
  }
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const strongPassword = password && password.length >= 10 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password);
  if (!email || !strongPassword) {
    throw new Error('Set ADMIN_EMAIL and a strong ADMIN_PASSWORD in backend/.env');
  }

  await connectDB();
  try {
    let admin = await User.findOne({ email });
    if (!admin) {
      admin = await User.create({ name: 'ParkPulse Admin', email, password, role: 'admin' });
    } else if (admin.role !== 'admin') {
      throw new Error('ADMIN_EMAIL already belongs to a non-admin account; no records were changed');
    }

    let location = await Location.findOne({ name: 'Central College Parking', address: 'Sri Eshwar College Road' });
    if (!location) {
      location = await Location.create({
        name: 'Central College Parking',
        address: 'Sri Eshwar College Road',
        city: 'Coimbatore',
        latitude: 10.935,
        longitude: 76.743,
        totalSlots: 20,
        hourlyRate: 25,
        createdBy: admin._id
      });
    }

    for (let i = 1; i <= 20; i++) {
      const slotNumber = `A-${String(i).padStart(2, '0')}`;
      const exists = await Slot.exists({ locationId: location._id, slotNumber });
      if (!exists) {
        await Slot.create({
          locationId: location._id,
          slotNumber,
          slotType: i % 5 === 0 ? 'ev' : 'car',
          status: 'available',
          isActive: true
        });
      }
    }
    console.log('Seed completed; existing users, locations, and spaces were left unchanged');
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch(err => {
  console.error(err.message);
  process.exitCode = 1;
});
