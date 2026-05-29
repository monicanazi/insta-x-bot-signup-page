// models/MessengerToken.js
const mongoose = require('mongoose');

const MessengerTokenSchema = new mongoose.Schema(
  {
    tenentId: {
      type: String,
      required: true,
      index: true
    },
    pageId: {
      type: String,
      required: true
    },
    pageName: {
      type: String,
      default: ''
    },
    pageAccessToken: {
      type: String,
      required: true
    },
    instagramAccountId: {
      type: String,
      default: null   // FB Page's linked IG Business Account ID (if any)
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true   // adds createdAt + updatedAt automatically
  }
);

// Compound index: one active page per tenant
MessengerTokenSchema.index({ tenentId: 1, pageId: 1 }, { unique: true });

module.exports = mongoose.model('MessengerToken', MessengerTokenSchema);