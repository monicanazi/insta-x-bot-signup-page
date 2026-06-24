const mongoose = require('mongoose');

const instaxbotPlatformKeySchema = new mongoose.Schema({
  platformToken: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  tenantId: {
    type: String,
    required: true,
    index: true,
  },
  adminApiKey: {
    type: String,
    required: true,
  },
  instagramUsername: {
    type: String,
    default: '',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  description: {
    type: String,
    default: '',
  },
  lastUsedAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
});

instaxbotPlatformKeySchema.statics.resolveKey = async function (platformToken) {
  const mapping = await this.findOne({
    platformToken,
    isActive: true,
  });
  if (!mapping) return null;
  mapping.lastUsedAt = new Date();
  await mapping.save();
  return mapping;
};

module.exports = mongoose.model('InstaxbotPlatformKey', instaxbotPlatformKeySchema);
