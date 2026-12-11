const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkingLocation', required: true, index: true },
  slotNumber: { type: String, required: true, trim: true },
  slotType: { type: String, enum: ['car', 'bike', 'ev'], default: 'car' },
  status: { type: String, enum: ['available', 'occupied', 'maintenance'], default: 'available' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ locationId: 1, slotNumber: 1 }, { unique: true });
module.exports = mongoose.model('ParkingSlot', schema);
