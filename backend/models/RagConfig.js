const mongoose = require('mongoose');

const RagConfigSchema = new mongoose.Schema({
  tenentId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  clientKey: {
    type: String,
    default: ''
  },
  instagramUsername: {
    type: String,
    default: ''
  },
  clientChatEnabled: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('RagConfig', RagConfigSchema);
