// frontend/src/pages/Billing.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Shown when subscription is expired OR user visits /billing
// - Free users: one-click renew (no payment)
// - Pro users: Razorpay payment flow
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react';
import axios from 'axios';

declare global {
  interface Window { Razorpay: any; }
}

const BASE_URL = 'https://app.instaxbot.com';
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

interface SubStatus {
  plan: 'free' | 'pro';
  status: 'active' | 'expired';
  expiry: string | null;
  daysRemaining: number;
  lastPaymentDate: string | null;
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

export default function Billing() {
  const [sub, setSub] = useState<SubStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => { fetchStatus(); }, []);

  const fetchStatus = async () => {
    try {
      const { data } = await axios.get(`${BASE_URL}/api/subscription/status`, { headers: authHeaders() });
      setSub(data);
    } catch {
      setMsg({ text: 'Failed to load subscription info.', ok: false });
    } finally {
      setLoading(false);
    }
  };

  const handleRenewFree = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await axios.post(`${BASE_URL}/api/subscription/renew-free`, {}, { headers: authHeaders() });
      setMsg({ text: '✅ Free plan renewed until the 1st of next month!', ok: true });
      fetchStatus();
    } catch {
      setMsg({ text: '❌ Failed to renew. Please try again.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradePro = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const loaded = await loadRazorpay();
      if (!loaded) {
        setMsg({ text: '❌ Razorpay script failed to load. Check your internet.', ok: false });
        return;
      }

      const { data: order } = await axios.post(
        `${BASE_URL}/api/subscription/create-order`,
        {},
        { headers: authHeaders() }
      );

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Instaxbot',
        description: 'Professional Plan — Monthly Subscription',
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
              { headers: authHeaders() }
            );
            setMsg({ text: '🎉 Professional plan activated! Full access unlocked.', ok: true });
            fetchStatus();
          } catch {
            setMsg({ text: '❌ Payment verification failed. Share payment ID with support.', ok: false });
          }
        },
        prefill: { name: '', email: '' },
        theme: { color: '#f97316' }, // Orange theme for Razorpay window
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', () => {
        setMsg({ text: '❌ Payment failed. Please try again.', ok: false });
      });
      rzp.open();
    } catch {
      setMsg({ text: '❌ Failed to initiate payment. Try again.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-500" />
      </div>
    );
  }

  const isExpired = sub?.status === 'expired';

  return (
    <div className="min-h-screen bg-gray-50 flex items-start justify-center py-14 px-4 font-sans">
      <div className="w-full max-w-4xl">
        
        {/* Current status block */}
        {sub && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 mb-10 shadow-sm max-w-2xl mx-auto">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs text-gray-400 uppercase tracking-widest">Current Plan</span>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-2xl font-bold capitalize text-gray-900">{sub.plan === 'pro' ? 'Professional' : 'Basic'}</span>
                  <span className={`px-2 py-0.5 text-xs rounded-full font-semibold ${isExpired ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                    }`}>
                    {isExpired ? 'EXPIRED' : 'ACTIVE'}
                  </span>
                </div>
              </div>
              <div className="text-right text-sm text-gray-400">
                {isExpired ? (
                  <span className="text-red-500 font-medium">Subscription expired</span>
                ) : (
                  <>
                    <span className="font-medium text-gray-700">{sub.daysRemaining} days left</span>
                    {sub.expiry && (
                      <div className="text-xs mt-0.5">
                        Expires {new Date(sub.expiry).toLocaleDateString()}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {isExpired && (
              <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                ⚠️ Your subscription has expired. All features are locked. Renew now to restore access.
              </div>
            )}
          </div>
        )}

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
              disabled={busy || (sub?.plan === 'free' && !isExpired)}
              className="w-full py-3 rounded-lg text-white font-bold bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-md"
            >
              Get Started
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
        {msg && (
          <div className={`mt-6 p-4 rounded-lg border text-sm max-w-2xl mx-auto text-center ${msg.ok ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'
            }`}>
            {msg.text}
          </div>
        )}

      </div>
    </div>
  );
}
