import { useState, useEffect } from 'react';

import { 
  Instagram, 
  RefreshCw, 
  Trash2, 
  ShieldCheck, 
  CheckCircle2, 
  Loader2,
  Lock
} from 'lucide-react';
import axios from 'axios';

interface ProfileData {
  username: string;
  name: string;
  profile_picture_url?: string;
  account_type?: string;
}

export default function Embed() {

  const [isChecking, setIsChecking] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [profileData, setProfileData] = useState<ProfileData | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchProfile = async () => {
    const tenentId = localStorage.getItem('tenentid');
    if (!tenentId) return;

    try {
      const response = await axios.get(
        `${window.location.origin}/api/profileroute/profile?tenentId=${tenentId}`,
        {
          headers: { 'ngrok-skip-browser-warning': 'true' }
        }
      );
      if (response.data && response.data.success) {
        setIsConnected(true);
        setProfileData(response.data.data);
        localStorage.setItem('instagramConnected', 'true');
        window.dispatchEvent(new CustomEvent('instagram-status-changed', { detail: { connected: true } }));
      } else {
        setIsConnected(false);
        setProfileData(null);
        localStorage.setItem('instagramConnected', 'false');
        window.dispatchEvent(new CustomEvent('instagram-status-changed', { detail: { connected: false } }));
      }
    } catch (error) {
      console.log('No connected Instagram account found or session expired');
      setIsConnected(false);
      setProfileData(null);
      localStorage.setItem('instagramConnected', 'false');
      window.dispatchEvent(new CustomEvent('instagram-status-changed', { detail: { connected: false } }));
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      console.log('Embed page received MessageEvent:', event.data);
      const isSuccess = event.data === 'instagramConnected' || (event.data && event.data.type === 'instagramConnected');
      const isError = event.data === 'instagramConnectionError' || (event.data && event.data.type === 'instagramConnectionError');
      const errorDetail = typeof event.data === 'object' && event.data?.error ? event.data.error : 'Connection failed';

      if (isSuccess) {
        console.log('Instagram account successfully connected!');
        fetchProfile();
      } else if (isError) {
        console.error('Instagram connection failed:', errorDetail);
        alert(`Failed to connect Instagram: ${errorDetail}`);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleConnect = () => {
    const tenantId = localStorage.getItem('tenentid');
    const dynamicRedirectUri = `${window.location.origin}/api/instagram_authroute/auth/instagram/callback`;
    console.log('Embed page initiating Instagram connection with redirect URI:', dynamicRedirectUri);
    const instagramOAuthUrl =
      'https://www.instagram.com/oauth/authorize?enable_fb_login=0&force_authentication=1&' +
      `client_id=1628360401362198&redirect_uri=${dynamicRedirectUri}&response_type=code&scope=instagram_business_basic%2Cinstagram_business_manage_messages%2Cinstagram_business_manage_comments&state=${tenantId || ''}`;

    const popupWidth = 600;
    const popupHeight = 700;
    const popupLeft = window.screenX + (window.innerWidth - popupWidth) / 2;
    const popupTop = window.screenY + (window.innerHeight - popupHeight) / 2;

    window.open(
      instagramOAuthUrl,
      'InstagramOAuth',
      `width=${popupWidth},height=${popupHeight},left=${popupLeft},top=${popupTop},resizable,scrollbars`
    );
  };

  const handleDisconnect = async () => {
    if (!confirm('Are you sure you want to disconnect your Instagram Business account? This will stop all active automation rules.')) {
      return;
    }

    setActionLoading(true);
    try {
      const response = await axios.post(`${window.location.origin}/api/instagram_authroute/disconnect`);
      if (response.data && response.data.success) {
        setIsConnected(false);
        setProfileData(null);
        localStorage.setItem('instagramConnected', 'false');
        window.dispatchEvent(new CustomEvent('instagram-status-changed', { detail: { connected: false } }));
      } else {
        alert(response.data.error || 'Failed to disconnect');
      }
    } catch (error) {
      console.error('Error disconnecting:', error);
      alert('Error disconnecting Instagram account');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReconnect = async () => {
    setActionLoading(true);
    try {
      const response = await axios.post(`${window.location.origin}/api/instagram_authroute/reconnect`);
      if (response.data && response.data.success) {
        setIsConnected(false);
        setProfileData(null);
        localStorage.setItem('instagramConnected', 'false');
        window.dispatchEvent(new CustomEvent('instagram-status-changed', { detail: { connected: false } }));
        handleConnect();
      } else {
        alert('Failed to clear connection details');
      }
    } catch (error) {
      console.error('Error initiating reconnect:', error);
      alert('Error reconnecting Instagram account');
    } finally {
      setActionLoading(false);
    }
  };

  if (isChecking) {
    return (
      <div className="flex items-center justify-center min-h-[500px] bg-gray-50/50 rounded-2xl">
        <div className="flex flex-col items-center">
          <Loader2 className="w-10 h-10 text-orange-500 animate-spin" />
          <p className="mt-4 text-sm font-medium text-gray-500">Loading details...</p>
        </div>
      </div>
    );
  }

  // Connected View
  if (isConnected && profileData) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        {/* Breadcrumb Header */}
        <div className="flex flex-col gap-1 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>Settings</span>
            <span>&rarr;</span>
            <span className="text-gray-900 font-medium">Manage Connected Account</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">Configure and monitor your Instagram Business account integration.</p>
        </div>

        {/* Two Column Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Account Profile Card */}
          <div className="md:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.02)] p-6 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Account Header */}
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-gradient-to-br from-pink-500 via-red-500 to-yellow-500 p-[3px] flex items-center justify-center shadow-md">
                  <div className="bg-white rounded-full w-full h-full p-0.5 overflow-hidden flex items-center justify-center">
                    {profileData.profile_picture_url ? (
                      <img src={profileData.profile_picture_url} className="h-full w-full rounded-full object-cover" alt="Instagram Profile" />
                    ) : (
                      <Instagram className="w-8 h-8 text-pink-600" />
                    )}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-gray-800 text-lg">@{profileData.username || profileData.name}</h3>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-600 border border-emerald-100">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5"></span>
                      Active
                    </span>
                  </div>
                  <p className="text-sm text-gray-400 mt-0.5">Platform: Instagram {profileData.account_type === 'CREATOR' ? 'Creator' : 'Business'}</p>
                </div>
              </div>

              {/* Active Permissions List */}
              <div className="space-y-3 border-t border-gray-50 pt-4">
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Active Permissions</h4>
                
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">Basic Profile Access</p>
                    <p className="text-xs text-gray-400 mt-0.5">Allows bot to fetch username and handle.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">Message Automation</p>
                    <p className="text-xs text-gray-400 mt-0.5">Enables automated replies to direct messages (DMs).</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">Comment Moderation</p>
                    <p className="text-xs text-gray-400 mt-0.5">Allows auto-replies to comments on your posts.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Reconnect / Disconnect Actions */}
            <div className="flex flex-wrap items-center gap-3 border-t border-gray-50 pt-6 mt-6">
              <button
                onClick={handleReconnect}
                disabled={actionLoading}
                className="inline-flex items-center px-4 py-2 border border-gray-200 hover:border-orange-500 rounded-xl text-sm font-semibold text-gray-600 hover:text-orange-500 bg-white transition-all disabled:opacity-50 gap-2"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Reconnect Account
              </button>
              <button
                onClick={handleDisconnect}
                disabled={actionLoading}
                className="inline-flex items-center px-4 py-2 border border-red-100 hover:bg-red-50 rounded-xl text-sm font-semibold text-red-500 bg-white transition-all disabled:opacity-50 gap-2"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Disconnect Account
              </button>
            </div>
          </div>

          {/* Right Automation Shield Card */}
          <div className="bg-gradient-to-br from-orange-50/50 to-orange-100/10 rounded-2xl border border-orange-100/50 p-6 space-y-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-orange-500" />
              <h3 className="font-semibold text-orange-950 text-sm">Automation Shield</h3>
            </div>
            
            <p className="text-xs text-gray-500 leading-relaxed">
              Your connection is secure and verified. InstaX Bot operates using secure token exchanges authorized directly through Facebook Graph API protocols.
            </p>

            <div className="space-y-3 pt-4 border-t border-orange-100/40">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400">System Status</span>
                <span className="font-bold text-emerald-600">Online</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400">API Endpoint</span>
                <span className="font-semibold text-gray-800">v23.0</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Disconnected/Connect View
  return (
    <div className="min-h-[500px] flex items-center justify-center px-4">
      <div className="bg-white shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-10 rounded-[24px] max-w-[420px] w-full text-center border border-gray-100">
        
        {/* Logo/Icon Area */}
        <div className="flex justify-center mb-6">
          <div className="h-20 w-20 rounded-full bg-gradient-to-br from-[#e52d27] to-[#ef8e38] flex items-center justify-center shadow-lg shadow-orange-200">
            <Instagram className="w-10 h-10 text-white" />
          </div>
        </div>

        {/* Title */}
        <h1 className="text-2xl font-bold text-gray-800 mb-4">Connect Instagram</h1>

        {/* Description */}
        <p className="text-gray-400 text-sm leading-relaxed mb-8 px-2">
          Automate your Instagram interactions, DMs, and comment moderator features with InstaX Bot!
        </p>

        {/* Button */}
        <button
          onClick={handleConnect}
          disabled={actionLoading}
          className="w-full py-3.5 bg-gradient-to-r from-[#e52d27] to-[#ef8e38] text-white rounded-[12px] font-semibold text-base flex items-center justify-center gap-2 hover:opacity-95 transition-all active:scale-[0.98] shadow-md shadow-orange-200 mb-8"
        >
          {actionLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Instagram className="w-5 h-5" />}
          Connect Instagram
        </button>

        {/* Footer Links */}
        <div className="space-y-4">
          <p className="text-xs text-gray-400 flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-gray-400" />
            Your data is secure with us.
          </p>
          <a
            href="/policy"
            className="text-orange-500 text-xs font-semibold hover:underline inline-flex items-center gap-1 transition-colors"
          >
            Privacy Policy
          </a>
        </div>
      </div>
    </div>
  );
}
