const ActivityLog = require('../models/ActivityLog');
module.exports = async (req, action, entityType, entityId, details = {}) => {
  await ActivityLog.create({
    actorId: req.user?._id,
    action,
    entityType,
    entityId,
    details,
    ipAddress: req.ip
  }).catch(() => {});
};
