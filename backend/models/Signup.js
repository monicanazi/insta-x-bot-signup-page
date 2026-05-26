const mongoose = require('mongoose');
const signupSchema = new mongoose.Schema({
  
  
    name: { type: String, required: true },
    email: { type: String, required: true },
    password: { type: String},
    phonenumber: {type:String},
    tenentId: { type: String, required: true},
    isAdmin: { type: Boolean, default: false },
    blocked: { type: Boolean, default: false },
    type:{ type: String},
    commentmoderation: { type: Boolean, default: true },
    
    // Subscription fields
    subscriptionPlan: { type: String, default: 'free' },
    subscriptionStatus: { type: String, default: 'active' },
    subscriptionExpiry: { type: Date },
    subscriptionStartDate: { type: Date },
    lastPaymentId: { type: String },
    lastPaymentDate: { type: Date },
    paymentHistory: [
      {
        paymentId: String,
        amount: Number,
        currency: String,
        status: String,
        paidAt: Date,
        plan: String
      }
    ]
  }, { timestamps: true });
  const Signup = mongoose.model('Signup', signupSchema);
  module.exports = Signup;

