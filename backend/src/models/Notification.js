const mongoose = require('mongoose');
module.exports = mongoose.model('Notification', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, enum: ['booking', 'system', 'alert'], default: 'system' },
  read: { type: Boolean, default: false }
}, { timestamps: true }));
