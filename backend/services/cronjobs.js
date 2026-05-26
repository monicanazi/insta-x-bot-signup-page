const cron = require('node-cron');
const Signup = require('../models/Signup');

/**
 * Calculates calendar-based next month first day.
 */
const getNextMonthFirstDay = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0);
};

const startCronJobs = () => {
  // Runs daily at midnight: '0 0 * * *'
  cron.schedule('0 0 * * *', async () => {
    try {
      const now = new Date();
      const nextMonthExpiry = getNextMonthFirstDay();

      // 1. Auto-downgrade expired PRO tenants to FREE (active)
      const proResult = await Signup.updateMany(
        {
          subscriptionExpiry: { $lt: now },
          subscriptionPlan: 'pro',
          blocked: { $ne: true }
        },
        {
          $set: {
            subscriptionPlan: 'free',
            subscriptionStatus: 'active',
            subscriptionExpiry: nextMonthExpiry,
            subscriptionStartDate: now
          }
        }
      );
      console.log(`[CRON] Downgraded ${proResult.modifiedCount} expired PRO users to FREE.`);

      // 2. Mark expired FREE tenants as expired (blocks access)
      const freeResult = await Signup.updateMany(
        {
          subscriptionExpiry: { $lt: now },
          subscriptionPlan: 'free',
          subscriptionStatus: 'active',
          blocked: { $ne: true }
        },
        {
          $set: {
            subscriptionStatus: 'expired'
          }
        }
      );
      console.log(`[CRON] Marked ${freeResult.modifiedCount} expired FREE users as expired.`);

    } catch (err) {
      console.error('[CRON] Midnight billing expiry sync job failed:', err);
    }
  });

  console.log('[CRON] Expiry validation and auto-downgrade jobs scheduled.');
};

module.exports = { startCronJobs };
