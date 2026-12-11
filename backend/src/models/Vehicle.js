const mongoose = require('mongoose');
module.exports = mongoose.model('Vehicle', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  plateNumber: { type: String, required: true, trim: true, uppercase: true },
  vehicleType: { type: String, enum: ['car', 'bike', 'ev'], required: true },
  make: String, model: String, color: String
}, { timestamps: true }));
