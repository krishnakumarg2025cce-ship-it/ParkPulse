const mongoose = require('mongoose');
module.exports = mongoose.model('ActivityLog', new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  entityType: String, entityId: mongoose.Schema.Types.ObjectId,
  details: mongoose.Schema.Types.Mixed, ipAddress: String
}, { timestamps: true }));
