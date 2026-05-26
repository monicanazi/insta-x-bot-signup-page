const mongoose = require('mongoose');

const addressSubSchema = new mongoose.Schema({
  name: { type: String, required: true },
  address: { type: String, required: true },
  pinCode: { type: String, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  country: { type: String, required: true, default: 'India' },
  isDefault: { type: Boolean, default: false },
  lastUsedAt: { type: Date, default: Date.now },
  shippingPartner: {
    partner_id: { type: String },
    partner_name: { type: String },
    shipping_cost: { type: Number }
  }
}, { _id: true, timestamps: true });

const customerSchema = new mongoose.Schema({
  tenentId: { type: String, required: true, index: true },
  phone: { type: String, required: true, index: true },
  name: { type: String, required: true },
  email: { type: String },
  addresses: [addressSubSchema]
}, { timestamps: true });

// Compound unique index ensuring phone + tenantId is unique per merchant
customerSchema.index({ tenentId: 1, phone: 1 }, { unique: true });

const Customer = mongoose.model('Customer', customerSchema);
module.exports = Customer;
