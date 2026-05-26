const Signup = require('../models/Signup');

/**
 * Monthly Calendar-Based logic: Expires precisely on the 1st of the next month.
 */
const getNextMonthFirstDay = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0);
};

/**
 * Renews the Free Plan for a calendar month.
 */
const renewFreePlan = async (tenentId) => {
  const now = new Date();
  const newExpiry = getNextMonthFirstDay();
  return await Signup.findOneAndUpdate(
    { tenentId }, 
    { 
      subscriptionPlan: 'free', 
      subscriptionStatus: 'active', 
      subscriptionExpiry: newExpiry, 
      subscriptionStartDate: now 
    }, 
    { new: true }
  );
};

/**
 * Activates or Renews the Pro Plan. Matches currency subunits (paise to rupees) and prevents duplicate logs.
 */
const renewProPlan = async (tenentId, paymentId, amount, currency) => {
  currency = currency || 'INR';
  const now = new Date();
  const newExpiry = getNextMonthFirstDay();
  const amountInRupees = Number(amount) / 100; // Razorpay uses paise

  const existing = await Signup.findOne({ tenentId });
  if (!existing) return null;

  // Double payment/Replay check
  const isDuplicate = (existing.paymentHistory || []).some(p => p.paymentId === paymentId);
  if (isDuplicate) {
    return await Signup.findOneAndUpdate(
      { tenentId },
      {
        subscriptionPlan: 'pro',
        subscriptionStatus: 'active',
        subscriptionExpiry: newExpiry,
        subscriptionStartDate: now,
        lastPaymentId: paymentId,
        lastPaymentDate: now
      },
      { new: true }
    );
  }

  return await Signup.findOneAndUpdate(
    { tenentId },
    {
      subscriptionPlan: 'pro',
      subscriptionStatus: 'active',
      subscriptionExpiry: newExpiry,
      subscriptionStartDate: now,
      lastPaymentId: paymentId,
      lastPaymentDate: now,
      $push: {
        paymentHistory: {
          paymentId: paymentId,
          amount: amountInRupees,
          currency: currency,
          status: 'success',
          paidAt: now,
          plan: 'pro'
        }
      }
    },
    { new: true }
  );
};

/**
 * Admin manual plan override.
 */
const adminSetPlan = async (userId, plan) => {
  const now = new Date();
  const newExpiry = getNextMonthFirstDay();

  return await Signup.findByIdAndUpdate(
    userId,
    {
      subscriptionPlan: plan,
      subscriptionStatus: 'active',
      subscriptionExpiry: plan === 'pro' ? newExpiry : null,
      subscriptionStartDate: now
    },
    { new: true }
  );
};
/**
 * Fetches status with real-time dynamic self-healing lazy evaluation for expiry.
 */
const getSubscriptionStatus = async (tenentId) => {
  let user = await Signup.findOne({ tenentId });
  if (!user) return null;

  const now = new Date();
  const isExpired = user.subscriptionExpiry && now > user.subscriptionExpiry;

  if (isExpired) {
    if (user.subscriptionPlan === 'pro') {
      // Lazy Auto-downgrade to FREE
      user = await Signup.findOneAndUpdate(
        { tenentId },
        {
          subscriptionPlan: 'free',
          subscriptionStatus: 'active',
          subscriptionExpiry: getNextMonthFirstDay(),
          subscriptionStartDate: now
        },
        { new: true }
      );
      console.log(`[LAZY SERVICE] Auto-downgraded tenant: ${tenentId} from PRO to FREE.`);
    } else if (user.subscriptionPlan === 'free' && user.subscriptionStatus === 'active') {
      // Mark expired FREE tenant as expired
      user = await Signup.findOneAndUpdate(
        { tenentId },
        { subscriptionStatus: 'expired' },
        { new: true }
      );
      console.log(`[LAZY SERVICE] Marked expired FREE tenant: ${tenentId} as expired.`);
    }
  }

  const daysRemaining = user.subscriptionExpiry
    ? Math.max(0, Math.ceil((user.subscriptionExpiry - now) / (1000 * 60 * 60 * 24)))
    : 0;
  
  return { 
    plan: user.subscriptionPlan, 
    status: user.subscriptionStatus, 
    expiry: user.subscriptionExpiry, 
    daysRemaining: daysRemaining, 
    lastPaymentDate: user.lastPaymentDate, 
    paymentHistory: (user.paymentHistory || []).slice(-5) 
  };
};

module.exports = { renewFreePlan, renewProPlan, adminSetPlan, getSubscriptionStatus };
