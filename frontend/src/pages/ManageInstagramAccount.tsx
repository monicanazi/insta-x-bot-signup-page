import { useState, useEffect } from 'react';
import {
  Instagram,
  Facebook,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Lock,
  Layers
} from 'lucide-react';

export default function ManageInstagramAccount() {
  const [isChecking, setIsChecking] = useState(true);
  const [instagramConnected, setInstagramConnected] = useState(false);
  const [instagramUsername, setInstagramUsername] = useState('');
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const [facebookConnected, setFacebookConnected] = useState(false);
  const [facebookPageName, setFacebookPageName] = useState('');
  const [isDisconnectingFb, setIsDisconnectingFb] = useState(false);

  const [oauthConfig, setOAuthConfig] = useState<{ facebookAppId: string; instagramClientId: string } | null>(null);

  useEffect(() => {
    const fetchOAuthConfig = async () => {
      try {
        const response = await fetch(`${window.location.origin}/api/config`);
        const data = await response.json();
        setOAuthConfig(data);
      } catch (error) {
        console.error('Error fetching OAuth config:', error);
      }
    };
    fetchOAuthConfig();
  }, []);

  const fetchInstagramStatus = async () => {
    const tenentId = localStorage.getItem('tenentid');
    if (!tenentId) return;
    try {
      const response = await fetch(
        `${window.location.origin}/api/dashboardroute/instagram-data?tenentId=${tenentId}`,
        { headers: { 'ngrok-skip-browser-warning': 'true' } }
      );
      const result = await response.json();
      if (result.success && result.data && result.data.profile) {
        setInstagramConnected(true);
        setInstagramUsername(result.data.profile.username || result.data.profile.name || '');
        localStorage.setItem(`ig_onboarding_done_${tenentId}`, 'true');
      } else {
        setInstagramConnected(false);
        setInstagramUsername('');
      }
    } catch (error) {
      console.error('Error checking Instagram status:', error);
    }
  };

  const fetchFacebookStatus = async () => {
    const tenentId = localStorage.getItem('tenentid');
    if (!tenentId) return;
    try {
      const response = await fetch(
        `${window.location.origin}/api/dashboardroute/facebook-data?tenentId=${tenentId}`,
        { headers: { 'ngrok-skip-browser-warning': 'true' } }
      );
      const result = await response.json();
      if (result.success && result.data && result.data.profile) {
        setFacebookConnected(true);
        setFacebookPageName(result.data.profile.name || 'Facebook Page');
      } else {
        setFacebookConnected(false);
        setFacebookPageName('');
      }
    } catch (error) {
      console.error('Error checking Facebook status:', error);
    }
  };

  const fetchStatus = async () => {
    setIsChecking(true);
    await Promise.all([fetchInstagramStatus(), fetchFacebookStatus()]);
    setIsChecking(false);
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  // Listen for OAuth popup success/failure messages in case they reconnect
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data === 'instagramConnected' || event.data === 'facebookConnected') {
        console.log('Account successfully connected/reconnected!', event.data);
        fetchStatus();
      } else if (event.data && event.data.type === 'instagramConnectionFailed') {
        console.error('Instagram account reconnection failed:', event.data.error);
        alert(event.data.error || 'Instagram connection failed. Please try again.');
      } else if (event.data && event.data.type === 'facebookConnectionFailed') {
        console.error('Facebook page reconnection failed:', event.data.error);
        alert(event.data.error || 'Facebook connection failed. Please try again.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleConnectInstagram = () => {
    const tenantId = localStorage.getItem('tenentid');
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
    const flowType = isMobile ? 'mobile' : 'desktop';
    const sourceScreen = 'settings';

    const redirectUri = encodeURIComponent(
      `${window.location.origin}/api/instagram_authroute/auth/instagram/callback`
    );
    const igClientId = oauthConfig?.instagramClientId || '1628360401362198';
    const instagramOAuthUrl =
      'https://www.instagram.com/oauth/authorize?enable_fb_login=0&force_authentication=1&' +
      `client_id=${igClientId}&redirect_uri=${redirectUri}&response_type=code` +
      `&scope=instagram_business_basic%2Cinstagram_business_manage_messages%2Cinstagram_business_manage_comments` +
      `&state=${tenantId || ''}:${flowType}:${sourceScreen}`;

    if (isMobile) {
      window.open(instagramOAuthUrl, 'InstagramOAuth');
      return;
    }

    const popupWidth = 600;
    const popupHeight = 700;
    const popupLeft = window.screenX + (window.innerWidth - popupWidth) / 2;
    const popupTop = window.screenY + (window.innerHeight - popupHeight) / 2;

    const popup = window.open(
      'https://www.instagram.com/accounts/logout/',
      'InstagramOAuth',
      `width=${popupWidth},height=${popupHeight},left=${popupLeft},top=${popupTop},resizable,scrollbars`
    );

    setTimeout(() => {
      if (popup && !popup.closed) {
        popup.location.href = instagramOAuthUrl;
      }
    }, 1500);
  };

  const handleConnectFacebook = () => {
    const tenantId = localStorage.getItem('tenentid');
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
    const flowType = isMobile ? 'mobile' : 'desktop';
    const sourceScreen = 'settings';

    const redirectUri = encodeURIComponent(
      `${window.location.origin}/api/instagram_authroute/auth/facebook/callback`
    );
    const scopes = [
      'email',
      'pages_messaging',
      'pages_read_engagement',
      'pages_manage_metadata',
      'pages_show_list',
      'instagram_business_basic',
      'instagram_business_manage_messages',
      'instagram_business_manage_comments'
    ].join(',');

    const fbAppId = oauthConfig?.facebookAppId || '1081720330011136';
    const facebookOAuthUrl =
      'https://www.facebook.com/dialog/oauth?' +
      `client_id=${fbAppId}&redirect_uri=${redirectUri}&response_type=code` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&state=${tenantId || ''}:${flowType}:${sourceScreen}`;

    if (isMobile) {
      window.open(facebookOAuthUrl, 'FacebookOAuth');
      return;
    }

    const popupWidth = 600;
    const popupHeight = 700;
    const popupLeft = window.screenX + (window.innerWidth - popupWidth) / 2;
    const popupTop = window.screenY + (window.innerHeight - popupHeight) / 2;

    const popup = window.open(
      'https://www.facebook.com/logout.php',
      'FacebookOAuth',
      `width=${popupWidth},height=${popupHeight},left=${popupLeft},top=${popupTop},resizable,scrollbars`
    );

    setTimeout(() => {
      if (popup && !popup.closed) {
        popup.location.href = facebookOAuthUrl;
      }
    }, 1500);
  };

  const handleDisconnectInstagram = async () => {
    if (!window.confirm('Are you sure you want to disconnect your Instagram Business account? Instagram automations will stop.')) return;
    setIsDisconnecting(true);
    const tenentId = localStorage.getItem('tenentid');
    try {
      const response = await fetch(
        `${window.location.origin}/api/dashboardroute/instagram-data?tenentId=${tenentId}`,
        { method: 'DELETE', headers: { 'ngrok-skip-browser-warning': 'true' } }
      );
      const result = await response.json();
      if (result.success) {
        setInstagramConnected(false);
        setInstagramUsername('');
        // If Facebook is also disconnected, remove onboarding flag
        if (!facebookConnected && tenentId) {
          localStorage.removeItem(`ig_onboarding_done_${tenentId}`);
        }
      } else {
        alert(result.message || 'Failed to disconnect Instagram account');
      }
    } catch (error) {
      console.error('Error disconnecting Instagram account:', error);
      alert('An error occurred while disconnecting Instagram.');
    } finally {
      setIsDisconnecting(false);
    }
  };

  const handleDisconnectFacebook = async () => {
    if (!window.confirm('Are you sure you want to disconnect your Facebook Page? Facebook automations will stop.')) return;
    setIsDisconnectingFb(true);
    const tenentId = localStorage.getItem('tenentid');
    try {
      const response = await fetch(
        `${window.location.origin}/api/dashboardroute/facebook-data?tenentId=${tenentId}`,
        { method: 'DELETE', headers: { 'ngrok-skip-browser-warning': 'true' } }
      );
      const result = await response.json();
      if (result.success) {
        setFacebookConnected(false);
        setFacebookPageName('');
        // If Instagram is also disconnected, remove onboarding flag
        if (!instagramConnected && tenentId) {
          localStorage.removeItem(`ig_onboarding_done_${tenentId}`);
        }
      } else {
        alert(result.message || 'Failed to disconnect Facebook Page');
      }
    } catch (error) {
      console.error('Error disconnecting Facebook page:', error);
      alert('An error occurred while disconnecting Facebook Page.');
    } finally {
      setIsDisconnectingFb(false);
    }
  };

  if (isChecking) {
    return (
      <div className="flex items-center justify-center p-12 bg-white rounded-2xl border border-gray-100 min-h-[300px]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-t-2 border-orange-500 border-solid rounded-full animate-spin"></div>
          <p className="text-sm font-medium text-gray-400">Checking connection status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-5">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2.5">
            <Layers className="w-6 h-6 text-orange-500" />
            Manage Connected Channels
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure, connect, and monitor your social media page integrations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Panels for Social Accounts */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Instagram Business Panel */}
          <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 border-b border-gray-50 pb-3">
              <Instagram className="w-5 h-5 text-[#E4405F]" />
              <h2 className="text-base font-bold text-gray-800">Instagram Automation Status</h2>
            </div>

            {instagramConnected ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 bg-gradient-to-tr from-[#FFB800] via-[#FF007A] to-[#8F00FF] rounded-2xl p-0.5 flex items-center justify-center shadow-sm">
                      <div className="w-full h-full bg-white rounded-[10px] flex items-center justify-center">
                        <Instagram className="w-6 h-6 text-[#E4405F]" />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        @{instagramUsername}
                        <span className="flex items-center gap-1 text-[10px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
                          <span className="w-1 h-1 rounded-full bg-green-500 animate-pulse"></span>
                          Active
                        </span>
                      </h3>
                      <p className="text-[11px] text-gray-400 mt-0.5">Connected: Instagram Business Account</p>
                    </div>
                  </div>
                </div>

                {/* Instagram Permissions */}
                <div className="bg-slate-50/50 rounded-xl p-4 space-y-2.5">
                  <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Active Permissions</h4>
                  <div className="space-y-2">
                    <div className="flex items-start gap-2 text-xs text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                      <span><span className="font-medium text-gray-800">Direct Messages</span> — Automated AI answers for direct messages (DMs).</span>
                    </div>
                    <div className="flex items-start gap-2 text-xs text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                      <span><span className="font-medium text-gray-800">Comment Automations</span> — Automated private replies to comments on feed posts.</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 border-t border-gray-50 pt-4">
                  <button
                    onClick={handleConnectInstagram}
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors shadow-sm"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reconnect
                  </button>
                  <button
                    onClick={handleDisconnectInstagram}
                    disabled={isDisconnecting}
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-50 rounded-xl hover:bg-red-100/50 transition-colors shadow-sm ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isDisconnecting ? 'Disconnecting...' : 'Disconnect'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50/50 rounded-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-rose-50 rounded-xl flex items-center justify-center mx-auto text-[#E4405F]">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Instagram Disconnected</h3>
                  <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 leading-relaxed">
                    Connect your Instagram Business account to automatically reply to DMs and moderate comments.
                  </p>
                </div>
                <button
                  onClick={handleConnectInstagram}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-gradient-to-r from-[#FFB800] to-[#E4405F] text-white text-xs font-bold rounded-xl shadow hover:opacity-95 transition-opacity"
                >
                  Connect Instagram
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Facebook Page Panel */}
          <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 border-b border-gray-50 pb-3">
              <Facebook className="w-5 h-5 text-[#1877F2]" />
              <h2 className="text-base font-bold text-gray-800">Facebook Messenger Status</h2>
            </div>

            {facebookConnected ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 bg-[#1877F2] rounded-2xl p-0.5 flex items-center justify-center shadow-sm">
                      <div className="w-full h-full bg-white rounded-[10px] flex items-center justify-center">
                        <Facebook className="w-6 h-6 text-[#1877F2]" />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        {facebookPageName}
                        <span className="flex items-center gap-1 text-[10px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
                          <span className="w-1 h-1 rounded-full bg-green-500 animate-pulse"></span>
                          Active
                        </span>
                      </h3>
                      <p className="text-[11px] text-gray-400 mt-0.5">Connected: Facebook Page Messenger</p>
                    </div>
                  </div>
                </div>

                {/* Facebook Permissions */}
                <div className="bg-slate-50/50 rounded-xl p-4 space-y-2.5">
                  <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Active Permissions</h4>
                  <div className="space-y-2">
                    <div className="flex items-start gap-2 text-xs text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                      <span><span className="font-medium text-gray-800">Messenger Integration</span> — Automated AI answers for Page messages.</span>
                    </div>
                    <div className="flex items-start gap-2 text-xs text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                      <span><span className="font-medium text-gray-800">Menu & Buttons</span> — Live chat persistence menu, quick replies and templates.</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 border-t border-gray-50 pt-4">
                  <button
                    onClick={handleConnectFacebook}
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors shadow-sm"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reconnect
                  </button>
                  <button
                    onClick={handleDisconnectFacebook}
                    disabled={isDisconnectingFb}
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-50 rounded-xl hover:bg-red-100/50 transition-colors shadow-sm ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isDisconnectingFb ? 'Disconnecting...' : 'Disconnect'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50/50 rounded-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-rose-50 rounded-xl flex items-center justify-center mx-auto text-[#1877F2]">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Facebook Messenger Disconnected</h3>
                  <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 leading-relaxed">
                    Connect your Facebook Page to automate incoming messages, persistent menus, and quick replies.
                  </p>
                </div>
                <button
                  onClick={handleConnectFacebook}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1877F2] text-white text-xs font-bold rounded-xl shadow hover:opacity-95 transition-opacity"
                >
                  Connect Facebook
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

        </div>

        {/* Quick Info Sidebar */}
        <div className="space-y-6">
          <div className="bg-gradient-to-b from-orange-50/50 to-orange-100/10 rounded-2xl border border-orange-100/50 p-5 space-y-4">
            <div className="flex items-center gap-2 text-orange-800">
              <ShieldCheck className="w-5 h-5" />
              <h3 className="text-sm font-bold">Automation Shield</h3>
            </div>
            <p className="text-xs text-orange-700/80 leading-relaxed">
              Your connection is secure and verified. InstaX Bot operates using secure token exchanges authorized directly through Facebook Graph API protocols.
            </p>
            <div className="border-t border-orange-100 pt-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">System Status</span>
                <span className="text-green-700 font-semibold">Online</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">API Endpoint</span>
                <span className="text-gray-700 font-medium">v21.0 / v24.0</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-5 text-center">
            <div className="pt-2 flex items-center justify-center gap-1.5 text-xs text-gray-400">
              <Lock className="w-3.5 h-3.5" />
              Secure connection via Meta OAuth
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
