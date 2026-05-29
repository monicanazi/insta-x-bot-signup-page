import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../config/Firebase-config';
import { clearStorage } from '../utils/storage';
import {
  Lock,
  Check,
  Loader2,
  ShieldAlert,
  ChevronRight,
  X
} from 'lucide-react';

export default function Embed() {
  const navigate = useNavigate();
  const [isChecking, setIsChecking] = useState(true);
  const [step, setStep] = useState(2); // Step 1: Login (done), Step 2: Connect, Step 3: Success
  const [oauthConfig, setOAuthConfig] = useState<{ facebookAppId: string; instagramClientId: string } | null>(null);
  const [connectedPlatform, setConnectedPlatform] = useState<'instagram' | 'facebook' | 'both'>('instagram');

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

  // Instagram connection is secure and managed via OAuth popup

  // Loader and status states
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Check if Instagram or Facebook is already connected
  useEffect(() => {
    const checkConnectionStatus = async () => {
      const tenentId = localStorage.getItem('tenentid');
      if (!tenentId) {
        setIsChecking(false);
        return;
      }
      try {
        const [igRes, fbRes] = await Promise.all([
          fetch(`${window.location.origin}/api/dashboardroute/instagram-data?tenentId=${tenentId}`, { headers: { 'ngrok-skip-browser-warning': 'true' } }),
          fetch(`${window.location.origin}/api/dashboardroute/facebook-data?tenentId=${tenentId}`, { headers: { 'ngrok-skip-browser-warning': 'true' } })
        ]);

        const igResult = await igRes.json();
        const fbResult = await fbRes.json();

        const hasInstagram = igResult.success && igResult.data && igResult.data.profile;
        const hasFacebook = fbResult.success && fbResult.data && fbResult.data.profile;

        if (hasInstagram || hasFacebook) {
          // Auto-mark onboarding done and go to dashboard directly
          localStorage.setItem(`ig_onboarding_done_${tenentId}`, 'true');
          navigate('/dashboard');
        }
      } catch (error) {
        console.error('Error checking account connection statuses:', error);
      } finally {
        setIsChecking(false);
      }
    };
    checkConnectionStatus();
  }, [navigate]);

  // Listen for OAuth popup success/failure messages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data === 'instagramConnected' || event.data === 'facebookConnected') {
        const platform = event.data === 'instagramConnected' ? 'instagram' : 'facebook';
        setConnectedPlatform(platform);
        console.log('Account successfully connected!', event.data);
        const tenentId = localStorage.getItem('tenentid');
        if (tenentId) {
          localStorage.setItem(`ig_onboarding_done_${tenentId}`, 'true');
        }

        // Advance to Step 3 (Success)
        setIsConnecting(false);
        setStep(3);

        // Redirect after a 2.5 second delay to show off the success state/animation
        setTimeout(() => {
          navigate('/dashboard');
        }, 2500);
      } else if (event.data && event.data.type === 'instagramConnectionFailed') {
        console.error('Instagram account connection failed:', event.data.error);
        setIsConnecting(false);
        setErrorMsg(event.data.error || 'Instagram connection failed. Please try again.');
      } else if (event.data && event.data.type === 'facebookConnectionFailed') {
        console.error('Facebook connection failed:', event.data.error);
        setIsConnecting(false);
        setErrorMsg(event.data.error || 'Facebook Page connection failed. Please try again.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [navigate]);

  const handleConnectFacebook = () => {
    setErrorMsg('');
    setIsConnecting(true);

    const tenantId = localStorage.getItem('tenentid');
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
    const flowType = isMobile ? 'mobile' : 'desktop';
    const sourceScreen = 'embed';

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
      `client_id=${fbAppId}` +
      `&redirect_uri=${redirectUri}` +
      `&response_type=code` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&state=${tenantId || ''}:${flowType}:${sourceScreen}`;

    openPopup(facebookOAuthUrl, isMobile);
  };

  const handleConnectInstagram = () => {
    setErrorMsg('');
    setIsConnecting(true);

    const tenantId = localStorage.getItem('tenentid');
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
    const flowType = isMobile ? 'mobile' : 'desktop';
    const sourceScreen = 'embed';

    const redirectUri = encodeURIComponent(
      `${window.location.origin}/api/instagram_authroute/auth/instagram/callback`
    );
    const scopes = [
      'instagram_business_basic',
      'instagram_business_manage_messages',
      'instagram_business_manage_comments'
    ].join(',');

    const igClientId = oauthConfig?.instagramClientId || '1628360401362198';
    const instagramOAuthUrl =
      'https://www.instagram.com/oauth/authorize?' +
      `enable_fb_login=0` +
      `&force_authentication=1` +
      `&client_id=${igClientId}` +
      `&redirect_uri=${redirectUri}` +
      `&response_type=code` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&state=${tenantId || ''}:${flowType}:${sourceScreen}`;

    openPopup(instagramOAuthUrl, isMobile);
  };

  const openPopup = (oauthUrl: string, isMobile: boolean) => {
    if (isMobile) {
      console.log('Mobile view detected. Opening OAuth in a new tab...');
      const popup = window.open(oauthUrl, 'OAuthPopup');
      const timer = setInterval(() => {
        if (popup && popup.closed) {
          clearInterval(timer);
          setIsConnecting(false);
        }
      }, 1000);
      return;
    }

    const popupWidth = 600;
    const popupHeight = 700;
    const popupLeft = window.screenX + (window.innerWidth - popupWidth) / 2;
    const popupTop = window.screenY + (window.innerHeight - popupHeight) / 2;

    const popup = window.open(
      'https://www.instagram.com/accounts/logout/',
      'OAuthPopup',
      `width=${popupWidth},height=${popupHeight},left=${popupLeft},top=${popupTop},resizable,scrollbars`
    );

    setTimeout(() => {
      if (popup && !popup.closed) {
        popup.location.href = oauthUrl;
      }
    }, 1500);

    const timer = setInterval(() => {
      if (popup && popup.closed) {
        clearInterval(timer);
        setIsConnecting(false);
      }
    }, 1000);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    } finally {
      clearStorage();
      navigate('/login');
    }
  };

  if (isChecking) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#FAFAFA]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 border-t-4 border-orange-500 border-solid rounded-full animate-spin"></div>
          <p className="text-base font-semibold text-gray-500">Initializing setup...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#A79277] flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden">

      {/* Dynamic CSS animations */}
      <style>{`
        @keyframes bounceSlow {
          0%, 100% { transform: translateY(0px) rotate(-12deg); }
          50% { transform: translateY(-6px) rotate(-8deg); }
        }
        @keyframes bounceSlowRight {
          0%, 100% { transform: translateY(0px) rotate(12deg); }
          50% { transform: translateY(-6px) rotate(8deg); }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        .anim-bounce-left {
          animation: bounceSlow 4s ease-in-out infinite;
        }
        .anim-bounce-right {
          animation: bounceSlowRight 4s ease-in-out infinite;
        }
        .anim-float {
          animation: float 3s ease-in-out infinite;
        }
        .step-transition {
          transition: all 0.40s cubic-bezier(0.4, 0, 0.2, 1);
        }
      `}</style>

      {/* Main Container */}
      <div className="max-w-[420px] w-full flex flex-col items-center relative z-10">

        {/* Setup Card */}
        <div className="bg-white shadow-[0_24px_64px_rgba(0,0,0,0.15)] rounded-[32px] p-6 md:p-8 w-full border border-gray-100 flex flex-col relative min-h-[480px]">

          {/* Close / Logout Button */}
          <button
            onClick={handleLogout}
            className="absolute top-5 right-5 text-gray-400 hover:text-gray-600 transition-colors p-1"
            aria-label="Logout and Close"
          >
            <X className="w-5 h-5" />
          </button>

          {step === 2 && (
            <div className="step-transition w-full flex flex-col flex-grow">

              {/* Podium Illustration Area */}
              <div className="relative flex justify-center mb-6 mt-4 h-[120px] items-center">
                {/* Custom Vector 3D Podium Illustration */}
                <svg viewBox="0 0 300 150" className="w-full max-w-[260px] h-[120px]">
                  <defs>
                    {/* Bottom Tier Gradients */}
                    <linearGradient id="bottomSide" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFA67A" />
                      <stop offset="100%" stopColor="#FF773D" />
                    </linearGradient>
                    <linearGradient id="bottomTop" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFEADF" />
                      <stop offset="100%" stopColor="#FFC8A9" />
                    </linearGradient>

                    {/* Middle Tier Gradients */}
                    <linearGradient id="middleSide" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFCA9E" />
                      <stop offset="100%" stopColor="#FF9D66" />
                    </linearGradient>
                    <linearGradient id="middleTop" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFF2EB" />
                      <stop offset="100%" stopColor="#FFDEC7" />
                    </linearGradient>

                    {/* Top Tier Gradients */}
                    <linearGradient id="topSide" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFE0CE" />
                      <stop offset="100%" stopColor="#FFBA88" />
                    </linearGradient>
                    <linearGradient id="topTop" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="100%" stopColor="#FFEFE5" />
                    </linearGradient>

                    {/* Shadow for podium */}
                    <radialGradient id="podiumShadow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="rgba(226, 92, 29, 0.2)" />
                      <stop offset="100%" stopColor="rgba(226, 92, 29, 0)" />
                    </radialGradient>
                  </defs>

                  {/* Base Shadow */}
                  <ellipse cx="150" cy="135" rx="100" ry="15" fill="url(#podiumShadow)" />

                  {/* Bottom Tier (Tier 1) */}
                  <path d="M 50 115 A 100 15 0 0 0 250 115 L 250 127 A 100 15 0 0 1 50 127 Z" fill="url(#bottomSide)" />
                  <ellipse cx="150" cy="115" rx="100" ry="15" fill="url(#bottomTop)" />

                  {/* Middle Tier (Tier 2) */}
                  <path d="M 68 93 A 82 13 0 0 0 232 93 L 232 105 A 82 13 0 0 1 68 105 Z" fill="url(#middleSide)" />
                  <ellipse cx="150" cy="93" rx="82" ry="13" fill="url(#middleTop)" />

                  {/* Top Tier (Tier 3) */}
                  <path d="M 88 71 A 62 10 0 0 0 212 71 L 212 83 A 62 10 0 0 1 88 83 Z" fill="url(#topSide)" />
                  <ellipse cx="150" cy="71" rx="62" ry="10" fill="url(#topTop)" />
                </svg>

                {/* Floating 3D Facebook Card */}
                <div className="absolute left-[18%] top-[12px] w-[56px] h-[56px] bg-white rounded-2xl shadow-[0_8px_20px_rgba(0,0,0,0.06)] border border-gray-100/50 flex items-center justify-center rotate-[-12deg] transition-all hover:scale-105 hover:rotate-[-6deg] duration-300">
                  <svg viewBox="0 0 24 24" className="w-9 h-9 text-[#1877F2]" fill="currentColor">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.469h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.469h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                </div>

                {/* Overlocking metallic Chain Link in center */}
                <div className="absolute left-1/2 top-[30px] -translate-x-1/2 z-10 pointer-events-none">
                  <svg viewBox="0 0 100 100" className="w-12 h-12 drop-shadow-[0_4px_6px_rgba(0,0,0,0.15)]" fill="none">
                    <rect x="25" y="42" width="40" height="16" rx="8" transform="rotate(-35 45 50)" stroke="#B3C0CD" strokeWidth="7" />
                    <rect x="35" y="42" width="40" height="16" rx="8" transform="rotate(35 55 50)" stroke="#E5EBF4" strokeWidth="7" />
                    <path d="M 52 35 A 8 8 0 0 1 58 45" stroke="#E5EBF4" strokeWidth="7" strokeLinecap="round" />
                  </svg>
                </div>

                {/* Floating 3D Instagram Card */}
                <div className="absolute right-[18%] top-[12px] w-[56px] h-[56px] bg-white rounded-2xl shadow-[0_8px_20px_rgba(0,0,0,0.06)] border border-gray-100/50 flex items-center justify-center rotate-[12deg] transition-all hover:scale-105 hover:rotate-[6deg] duration-300">
                  <svg viewBox="0 0 24 24" className="w-9 h-9 text-[#E4405F]" fill="currentColor">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
                  </svg>
                </div>
              </div>

              {/* Headings */}
              <div className="text-center mb-6">
                <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                  Welcome to <span className="text-[#FF5328]">InstaX bot</span>
                </h2>
                <p className="text-gray-500 text-xs md:text-sm mt-2 max-w-[340px] mx-auto leading-relaxed">
                  To start automating Instagram, connect your accounts and grant permissions.
                </p>
              </div>

              {/* Mockup Styled Rows */}
              <div className="space-y-3 mb-6">

                {/* Row 1: Connect Facebook */}
                <button
                  onClick={handleConnectFacebook}
                  disabled={isConnecting}
                  className="w-full flex items-center justify-between p-4 bg-white border border-gray-100 rounded-2xl hover:bg-slate-50/50 hover:border-slate-200 transition-all duration-200 shadow-[0_2px_8px_rgba(0,0,0,0.02)] text-left group disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-[#1877F2] flex items-center justify-center shrink-0 shadow-sm shadow-[#1877F2]/20">
                      <svg viewBox="0 0 24 24" className="w-5.5 h-5.5 text-white" fill="currentColor">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.469h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.469h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-800 leading-tight">Connect Facebook</p>
                      <p className="text-xs text-gray-400 mt-0.5">We use Facebook to authorize your instagram.</p>
                    </div>
                  </div>
                  {isConnecting ? (
                    <Loader2 className="w-4.5 h-4.5 text-orange-500 animate-spin shrink-0" />
                  ) : (
                    <ChevronRight className="w-4.5 h-4.5 text-gray-300 group-hover:text-gray-400 transition-colors shrink-0" />
                  )}
                </button>

                {/* Row 2: Link Instagram Business Account */}
                <button
                  onClick={handleConnectInstagram}
                  disabled={isConnecting}
                  className="w-full flex items-center justify-between p-4 bg-white border border-gray-100 rounded-2xl hover:bg-slate-50/50 hover:border-slate-200 transition-all duration-200 shadow-[0_2px_8px_rgba(0,0,0,0.02)] text-left group disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#FFB800] via-[#FF007A] to-[#7A00FF] flex items-center justify-center shrink-0 shadow-sm shadow-[#FF007A]/20">
                      <svg viewBox="0 0 24 24" className="w-5.5 h-5.5 text-white" fill="currentColor">
                        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-800 leading-tight">Link Instagram Business account</p>
                      <p className="text-xs text-gray-400 mt-0.5">Connect your Instagram Business account.</p>
                    </div>
                  </div>
                  {isConnecting ? (
                    <Loader2 className="w-4.5 h-4.5 text-orange-500 animate-spin shrink-0" />
                  ) : (
                    <ChevronRight className="w-4.5 h-4.5 text-gray-300 group-hover:text-gray-400 transition-colors shrink-0" />
                  )}
                </button>

                {/* Row 3: Grant Required Permissions */}
                <button
                  onClick={handleConnectFacebook}
                  disabled={isConnecting}
                  className="w-full flex items-center justify-between p-4 bg-white border border-gray-100 rounded-2xl hover:bg-slate-50/50 hover:border-slate-200 transition-all duration-200 shadow-[0_2px_8px_rgba(0,0,0,0.02)] text-left group disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-[#E86C15] flex items-center justify-center shrink-0 shadow-sm shadow-[#E86C15]/20">
                      <svg viewBox="0 0 24 24" className="w-5.5 h-5.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-800 leading-tight">Grant required permissions</p>
                      <p className="text-xs text-gray-400 mt-0.5">Allow necessary permissions for automation.</p>

                    </div>
                  </div>
                  {isConnecting ? (
                    <Loader2 className="w-4.5 h-4.5 text-orange-500 animate-spin shrink-0" />
                  ) : (
                    <ChevronRight className="w-4.5 h-4.5 text-gray-300 group-hover:text-gray-400 transition-colors shrink-0" />
                  )}
                </button>

              </div>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-xl mb-4 text-xs text-red-600 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  {errorMsg}
                </div>
              )}

              {/* Secure Footer */}
              <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-gray-400 font-semibold">
                <Lock className="w-3.5 h-3.5 text-gray-400" />
                Your data is secure with us. We never post without your permission.
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="step-transition flex-grow flex flex-col items-center justify-center text-center py-10">
              {/* Animated Success Ring */}
              <div className="relative mb-8">
                <div className="absolute inset-0 bg-green-100 rounded-full scale-125 blur-sm animate-pulse opacity-50"></div>
                <div className="relative w-20 h-20 bg-green-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-green-500/20">
                  <Check className="w-10 h-10" strokeWidth={3.5} />
                </div>
              </div>

              <h2 className="text-2xl font-black text-gray-900 tracking-tight mb-2">
                Setup Complete!
              </h2>
              <p className="text-gray-500 text-sm max-w-xs mx-auto leading-relaxed">
                {connectedPlatform === 'instagram'
                  ? 'Instagram Business Account successfully linked to your workspace.'
                  : 'Facebook Page successfully linked to your workspace.'}
              </p>

              <div className="mt-8 flex items-center gap-2 text-xs font-bold text-green-700 bg-green-50 border border-green-200 px-4 py-2 rounded-2xl">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Redirecting to your dashboard...
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
