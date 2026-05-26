import { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

const PLAN_FEATURES: Record<string, Record<string, boolean>> = {
  free: {
    commentAutomation: true,
    storyAutomation:   true,
    aiAgent:           false,
    productCatalog:    false,
    analytics:         false,
    liveChat:          false,
    vectorDB:          false,
    templateMessages:  false,
  },
  pro: {
    commentAutomation: true,
    storyAutomation:   true,
    aiAgent:           true,
    productCatalog:    true,
    analytics:         true,
    liveChat:          true,
    vectorDB:          true,
    templateMessages:  true,
  },
};

interface FeatureGateProps {
  feature:  string;
  children: ReactNode;
}

export function FeatureGate({ feature, children }: FeatureGateProps) {
  const plan   = localStorage.getItem('subscriptionPlan') || 'free';
  const status = localStorage.getItem('subscriptionStatus') || 'active';

  if (status === 'expired') {
    return <LockedOverlay reason="expired" feature={feature} />;
  }

  if (!PLAN_FEATURES[plan]?.[feature]) {
    return <LockedOverlay reason="upgrade" feature={feature} />;
  }

  return <>{children}</>;
}

function LockedOverlay({ reason, feature }: { reason: string; feature: string }) {
  const nav = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center min-h-[300px] gap-4 bg-gray-50 rounded-xl border border-dashed border-gray-300 p-8">
      <div className="text-5xl">🔒</div>
      <h3 className="font-semibold text-gray-800 text-lg text-center">
        {reason === 'expired' ? 'Subscription Expired' : 'Pro Feature'}
      </h3>
      <p className="text-gray-500 text-sm text-center max-w-xs">
        {reason === 'expired'
          ? 'Renew your plan to continue using this feature.'
          : `Upgrade to Pro to unlock ${feature}.`}
      </p>
      <button
        onClick={() => nav('/billing')}
        className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
      >
        {reason === 'expired' ? 'Renew Now' : 'Upgrade to Pro'}
      </button>
    </div>
  );
}
