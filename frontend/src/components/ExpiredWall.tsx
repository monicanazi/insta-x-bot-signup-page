// frontend/src/components/ExpiredWall.tsx
// ─────────────────────────────────────────────────────────────────────────────
// THIS IS THE MAIN FEATURE:
// When a user's subscription expires, this full-screen wall appears.
// They CANNOT access any part of the app until they renew.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react';
import axios from 'axios';
import { getWithExpiry, saveWithExpiry } from '../utils/storage';

const BASE_URL = 'https://nonevangelically-frazzled-sylvie.ngrok-free.dev';

declare global {
  interface Window { Razorpay: any; }
}

const loadRazorpay = () =>
  new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

interface SubStatus {
  plan: 'free' | 'pro';
  status: 'active' | 'expired';
  daysRemaining: number;
  expiry: string | null;
}

interface ExpiredWallProps {
  children: React.ReactNode;
}

export function ExpiredWall({ children }: ExpiredWallProps) {
  const [sub, setSub] = useState<SubStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const token = getWithExpiry('token');
  const isAdmin = getWithExpiry('isAdmin') === 'true';

  useEffect(() => {
    if (!token || isAdmin) {
      setLoaded(true);
      return;
    }
    const cachedStatus = getWithExpiry('subscriptionStatus');
    const cachedExpiry = getWithExpiry('subscriptionExpiry');
    const now = new Date();

    if (cachedStatus === 'expired' || (cachedExpiry && new Date(cachedExpiry) < now)) {
      setSub({
        plan: (getWithExpiry('subscriptionPlan') as 'free' | 'pro') || 'free',
        status: 'expired',
        daysRemaining: 0,
        expiry: cachedExpiry,
      });
    }
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    try {
      const { data } = await axios.get(`${BASE_URL}/api/subscription/status`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'ngrok-skip-browser-warning': 'true'
        },
      });
      setSub(data);
      saveWithExpiry('subscriptionPlan', data.plan, 30);
      saveWithExpiry('subscriptionStatus', data.status, 30);
      saveWithExpiry('subscriptionExpiry', data.expiry || '', 30);
    } catch (err) {
      console.error('fetchStatus failed:', err);
      // Fallback to cache if available
      const cachedStatus = getWithExpiry('subscriptionStatus');
      const cachedPlan = getWithExpiry('subscriptionPlan');
      const cachedExpiry = getWithExpiry('subscriptionExpiry');
      if (cachedStatus) {
        setSub({
          plan: (cachedPlan as 'free' | 'pro') || 'free',
          status: cachedStatus as 'active' | 'expired',
          daysRemaining: cachedExpiry ? Math.max(0, Math.ceil((new Date(cachedExpiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : 0,
          expiry: cachedExpiry,
        });
      } else {
        // Strict default: block access if status cannot be fetched or verified
        setSub({
          plan: 'free',
          status: 'expired',
          daysRemaining: 0,
          expiry: null,
        });
      }
    } finally {
      setLoaded(true);
    }
  };

  const handleRenewFree = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await axios.post(
        `${BASE_URL}/api/subscription/renew-free`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage({ text: '✅ Free plan renewed successfully! Loading your dashboard...', ok: true });
      setTimeout(() => {
        fetchStatus();
        setMessage(null);
      }, 1500);
    } catch {
      setMessage({ text: '❌ Failed to renew. Please try again.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradePro = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const ok = await loadRazorpay();
      if (!ok) {
        setMessage({ text: '❌ Payment gateway failed to load. Check your internet connection.', ok: false });
        setBusy(false);
        return;
      }

      const { data: order } = await axios.post(
        `${BASE_URL}/api/subscription/create-order`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Instaxbot',
        description: 'Professional Plan — Monthly Renewal',
        order_id: order.orderId,
        handler: async (response: any) => {
          try {
            await axios.post(
              `${BASE_URL}/api/subscription/verify-payment`,
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              { headers: { Authorization: `Bearer ${token}` } }
            );
            setMessage({ text: '🎉 Professional plan activated! Loading your dashboard...', ok: true });
            setTimeout(() => {
              fetchStatus();
              setMessage(null);
            }, 1500);
          } catch {
            setMessage({ text: '❌ Payment verification failed. Contact support.', ok: false });
          }
        },
        prefill: { name: '', email: '' },
        theme: { color: '#f97316' }, // Orange theme
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', () => {
        setMessage({ text: '❌ Payment failed. Please try again.', ok: false });
      });
      rzp.open();
    } catch {
      setMessage({ text: '❌ Failed to initiate payment. Please try again.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-500" />
      </div>
    );
  }

  if (isAdmin || !token) {
    return <>{children}</>;
  }

  if (sub && sub.status === 'active') {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center px-4 py-12 font-sans relative">

      {/* Top Banner Alert */}
      <div className="absolute top-0 left-0 w-full bg-red-600 text-white text-center py-2 text-sm font-semibold shadow-md z-50">
        🔒 Subscription Expired: Please choose a plan below to restore access to your account.
      </div>

      <div className="w-full max-w-4xl mt-10">

        {/* Pricing Header */}
        <div className="text-center mb-10">
          <span className="inline-block px-3 py-1 bg-orange-100 text-orange-600 text-xs font-semibold rounded-full mb-4">
            Simple Pricing
          </span>
          <h1 className="text-4xl font-extrabold text-gray-900 mb-2">
            Choose Your <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-red-600">Growth Plan</span>
          </h1>
          <p className="text-gray-500">No hidden fees. Cancel anytime.</p>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">

          {/* Basic Plan */}
          <div className="bg-white rounded-2xl p-8 flex flex-col border-2 border-orange-500 relative shadow-lg">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-400 to-red-500 rounded-t-xl opacity-50"></div>
            <div className="absolute top-2 right-2 text-orange-500">✨</div>

            <div className="mb-6">
              <h2 className="text-xl font-bold text-gray-900">Basic</h2>
              <p className="text-sm text-gray-400 mt-1">Perfect for getting started</p>
            </div>

            <div className="mb-8">
              <span className="text-3xl font-bold text-gray-900">Free Trial</span>
            </div>

            <div className="flex-grow bg-[#fff8f5] rounded-xl p-6 mb-8 border border-orange-50">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">Included Features</p>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Comments Automation</p>
                    <p className="text-xs text-gray-400">Auto-reply to post comments</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Story Comments Automation</p>
                    <p className="text-xs text-gray-400">Auto-reply to story comments</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">24/7 Support</p>
                    <p className="text-xs text-gray-400">Get help when you need it</p>
                  </div>
                </li>
              </ul>
            </div>

            <button
              onClick={handleRenewFree}
              disabled={busy}
              className="w-full py-3 rounded-lg text-white font-bold bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-md"
            >
              {busy ? 'Processing...' : 'Get Started'}
            </button>
          </div>

          {/* Professional Plan */}
          <div className="bg-white rounded-2xl p-8 flex flex-col border-2 border-orange-500 relative shadow-lg transform md:-translate-y-2">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-400 to-red-500 rounded-t-xl opacity-50"></div>
            <div className="absolute top-2 right-2 text-orange-500">✨</div>

            <div className="mb-6">
              <h2 className="text-xl font-bold text-gray-900">Professional</h2>
              <p className="text-sm text-gray-400 mt-1">Perfect for growing businesses</p>
            </div>

            <div className="mb-8 flex items-end gap-1">
              <span className="text-4xl font-bold text-gray-900">₹999</span>
              <span className="text-sm text-gray-400 mb-1">/month</span>
            </div>

            <div className="flex-grow bg-[#fff8f5] rounded-xl p-6 mb-8 border border-orange-50">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">Included Features</p>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Advanced Auto-Replies to DM</p>
                    <p className="text-xs text-gray-400">AI-powered responses</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Comment Automation</p>
                    <p className="text-xs text-gray-400">Auto-reply to comments</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Story Automation</p>
                    <p className="text-xs text-gray-400">Auto-reply to story comments</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Product Catalogue</p>
                    <p className="text-xs text-gray-400">Swipeable product carousels</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Unlimited Contacts & DM</p>
                    <p className="text-xs text-gray-400">No cap on contacts or replies</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Chat to Checkout</p>
                    <p className="text-xs text-gray-400">Complete purchases in Instagram chat</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-orange-500 mt-0.5">✓</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Order to Delivery</p>
                    <p className="text-xs text-gray-400">Manage orders through delivery</p>
                  </div>
                </li>
              </ul>
            </div>

            <button
              onClick={handleUpgradePro}
              disabled={busy}
              className="w-full py-3 rounded-lg text-white font-bold bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 disabled:opacity-50 transition shadow-md"
            >
              {busy ? 'Processing...' : 'Get Started'}
            </button>
          </div>
        </div>

        {/* Message */}
        {message && (
          <div className={`mt-6 p-4 rounded-lg border text-sm max-w-2xl mx-auto text-center ${message.ok
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
            {message.text}
          </div>
        )}

        {/* Logout option */}
        <div className="text-center mt-8">
          <button
            onClick={() => {
              localStorage.clear();
              window.location.href = '/login';
            }}
            className="text-gray-400 text-sm hover:text-gray-600 underline transition"
          >
            Log out and switch account
          </button>
        </div>

      </div>
    </div>
  );
}
