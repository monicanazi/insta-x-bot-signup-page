const { PLAN_FEATURES } = require('../config/planFeatures');
const Signup = require('../models/Signup');

/**
 * Helper to calculate calendar-based next month first day.
 */
const getNextMonthFirstDay = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0);
};

/**
 * Middleware: Enforces that the request's tenant ID matches the authenticated user's tenant ID.
 * Prevents tenant data leaks. Overwrites body/query tenant fields if missing.
 */
const tenantIsolation = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized: User not authenticated.' });
  }

  // Admins can bypass tenant isolation to manage other tenants
  if (req.user.isAdmin) {
    return next();
  }

  const authenticatedTenant = req.user.tenentId;
  const bodyTenant = req.body.tenentId || req.body.tenantId;
  const queryTenant = req.query.tenentId || req.query.tenantId;
  const paramTenant = req.params.tenentId || req.params.tenantId;

  if (bodyTenant && bodyTenant !== authenticatedTenant) {
    return res.status(403).json({ error: 'Tenant isolation violation: Body tenantId mismatch.' });
  }
  if (queryTenant && queryTenant !== authenticatedTenant) {
    return res.status(403).json({ error: 'Tenant isolation violation: Query tenantId mismatch.' });
  }
  if (paramTenant && paramTenant !== authenticatedTenant) {
    return res.status(403).json({ error: 'Tenant isolation violation: Param tenantId mismatch.' });
  }

  // Inject or overwrite to guarantee safe database queries
  req.body.tenentId = authenticatedTenant;
  req.body.tenantId = authenticatedTenant;
  req.query.tenentId = authenticatedTenant;
  req.query.tenantId = authenticatedTenant;

  next();
};

/**
 * Middleware: Feature Gating check.
 * Dynamically resolves plan updates, handles lazy evaluations for subscription expiry,
 * checks if the requested feature is enabled on the tenant's current active plan.
 */
const requireFeature = (featureName) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
      }

      // Admins bypass subscription checks
      if (req.user.isAdmin) {
        return next();
      }

      const tenentId = req.user.tenentId;
      const now = new Date();

      // Fetch user from DB to guarantee real-time subscription details
      const user = await Signup.findOne({ tenentId });
      if (!user) {
        return res.status(404).json({ error: 'User tenant profile not found.' });
      }

      // 1. Account block check
      if (user.blocked) {
        return res.status(403).json({ error: 'Account blocked. Access denied.', code: 'ACCOUNT_BLOCKED' });
      }

      // 2. Lazy Expiry Evaluation & Auto-Downgrade
      if (user.subscriptionExpiry && now > user.subscriptionExpiry) {
        if (user.subscriptionPlan === 'pro') {
          // Auto-downgrade PRO to FREE
          user.subscriptionPlan = 'free';
          user.subscriptionStatus = 'active';
          user.subscriptionExpiry = getNextMonthFirstDay();
          user.subscriptionStartDate = now;
          await user.save();
          console.log(`[LAZY EVAL] Auto-downgraded expired PRO user: ${tenentId} to FREE.`);
        } else if (user.subscriptionPlan === 'free' && user.subscriptionStatus === 'active') {
          // Mark expired FREE plan as expired
          user.subscriptionStatus = 'expired';
          await user.save();
          console.log(`[LAZY EVAL] Marked expired FREE user: ${tenentId} as expired.`);
        }
      }

      // 3. Expiration wall check
      if (user.subscriptionStatus === 'expired') {
        return res.status(403).json({
          error: 'Subscription expired. Please renew.',
          code: 'SUBSCRIPTION_EXPIRED',
          message: 'Your subscription has expired. Access to features is restricted.'
        });
      }

      // 4. Feature plan check
      const currentPlan = user.subscriptionPlan || 'free';
      const features = PLAN_FEATURES[currentPlan];

      if (!features || !features[featureName]) {
        return res.status(403).json({
          error: `Feature '${featureName}' locked on your plan.`,
          code: 'FEATURE_LOCKED',
          message: `The '${featureName}' feature is a premium capability. Please upgrade to Pro.`
        });
      }

      next();
    } catch (error) {
      console.error('Subscription check error:', error);
      res.status(500).json({ error: 'Error validating subscription features.' });
    }
  };
};

module.exports = {
  tenantIsolation,
  requireFeature
};
