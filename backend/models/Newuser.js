const mongoose = require('mongoose');
const newuserSchema = new mongoose.Schema({
  
  
    senderId: { type: String, required: true },
    username: { type: String, required: true },
    name: { type: String, required: true },
    profile_pic:{ type: String },
    tenentId: { type: String, required: true },
    platform: { type: String, enum: ['instagram', 'facebook'], default: 'instagram' }
    
  }, { timestamps: true });

newuserSchema.pre('save', function(next) {
  if (!this.platform) {
    this.platform = (global.__currentPlatformMap && global.__currentPlatformMap.get(this.tenentId)) || 'instagram';
  }
  next();
});

const Newuser = mongoose.model('Newuser', newuserSchema);
module.exports = Newuser;