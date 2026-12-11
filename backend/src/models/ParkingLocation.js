const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  address: { type: String, required: true },
  city: { type: String, required: true, index: true },
  latitude: Number,
  longitude: Number,
  totalSlots: { type: Number, required: true, min: 0 },
  hourlyRate: { type: Number, required: true, min: 0 },
  imageUrl: { type: String, default: '' },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
schema.index({ name: 'text', address: 'text', city: 1 });
module.exports = mongoose.model('ParkingLocation', schema);
