import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BASE_URL = 'https://nonevangelically-frazzled-sylvie.ngrok-free.dev';

export function SubscriptionBanner() {
  const [sub, setSub] = useState<{ status: string; daysRemaining: number; plan: string } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    axios
      .get(`${BASE_URL}/api/subscription/status`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => setSub(data))
      .catch(() => { });
  }, []);

  if (!sub || dismissed) return null;

  if (sub.status === 'expired') {
    return (
      <div className="w-full bg-red-600 text-white text-sm px-4 py-2 flex items-center justify-between z-50">
        <span>⚠️ Your subscription has expired. Features are locked.</span>
        <div className="flex gap-3">
          <button onClick={() => navigate('/billing')} className="underline font-semibold">
            Renew Now →
          </button>
          <button onClick={() => setDismissed(true)} className="opacity-70 hover:opacity-100">✕</button>
        </div>
      </div>
    );
  }

  if (sub.status === 'active' && sub.daysRemaining <= 5) {
    return (
      <div className="w-full bg-amber-500 text-white text-sm px-4 py-2 flex items-center justify-between z-50">
        <span>⏳ Your {sub.plan} plan expires in {sub.daysRemaining} day{sub.daysRemaining !== 1 ? 's' : ''}.</span>
        <div className="flex gap-3">
          <button onClick={() => navigate('/billing')} className="underline font-semibold">
            Renew →
          </button>
          <button onClick={() => setDismissed(true)} className="opacity-70 hover:opacity-100">✕</button>
        </div>
      </div>
    );
  }

  return null;
}
