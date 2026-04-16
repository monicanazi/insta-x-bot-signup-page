import { useEffect, useRef, useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, CheckCircle2, ChevronDown } from 'lucide-react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import InstaxbotLogo from '../assets/Instaxbot_Logo2.jpeg';
import RobotImage from '../assets/signup.png';

const countryCodeOptions = [
  { code: '+93', label: 'AF +93' },
  { code: '+355', label: 'AL +355' },
  { code: '+213', label: 'DZ +213' },
  { code: '+1-684', label: 'AS +1-684' },
  { code: '+376', label: 'AD +376' },
  { code: '+244', label: 'AO +244' },
  { code: '+1-264', label: 'AI +1-264' },
  { code: '+672', label: 'AQ +672' },
  { code: '+1-268', label: 'AG +1-268' },
  { code: '+54', label: 'AR +54' },
  { code: '+374', label: 'AM +374' },
  { code: '+297', label: 'AW +297' },
  { code: '+61', label: 'AU +61' },
  { code: '+43', label: 'AT +43' },
  { code: '+994', label: 'AZ +994' },
  { code: '+1-242', label: 'BS +1-242' },
  { code: '+973', label: 'BH +973' },
  { code: '+880', label: 'BD +880' },
  { code: '+1-246', label: 'BB +1-246' },
  { code: '+375', label: 'BY +375' },
  { code: '+32', label: 'BE +32' },
  { code: '+501', label: 'BZ +501' },
  { code: '+229', label: 'BJ +229' },
  { code: '+1-441', label: 'BM +1-441' },
  { code: '+975', label: 'BT +975' },
  { code: '+591', label: 'BO +591' },
  { code: '+387', label: 'BA +387' },
  { code: '+267', label: 'BW +267' },
  { code: '+55', label: 'BR +55' },
  { code: '+246', label: 'IO +246' },
  { code: '+1-284', label: 'VG +1-284' },
  { code: '+673', label: 'BN +673' },
  { code: '+359', label: 'BG +359' },
  { code: '+226', label: 'BF +226' },
  { code: '+257', label: 'BI +257' },
  { code: '+855', label: 'KH +855' },
  { code: '+237', label: 'CM +237' },
  { code: '+1', label: 'CA +1' },
  { code: '+238', label: 'CV +238' },
  { code: '+1-345', label: 'KY +1-345' },
  { code: '+236', label: 'CF +236' },
  { code: '+235', label: 'TD +235' },
  { code: '+56', label: 'CL +56' },
  { code: '+86', label: 'CN +86' },
  { code: '+57', label: 'CO +57' },
  { code: '+269', label: 'KM +269' },
  { code: '+682', label: 'CK +682' },
  { code: '+506', label: 'CR +506' },
  { code: '+385', label: 'HR +385' },
  { code: '+53', label: 'CU +53' },
  { code: '+599', label: 'CW +599' },
  { code: '+357', label: 'CY +357' },
  { code: '+420', label: 'CZ +420' },
  { code: '+243', label: 'CD +243' },
  { code: '+45', label: 'DK +45' },
  { code: '+253', label: 'DJ +253' },
  { code: '+1-767', label: 'DM +1-767' },
  { code: '+1-809', label: 'DO +1-809' },
  { code: '+593', label: 'EC +593' },
  { code: '+20', label: 'EG +20' },
  { code: '+503', label: 'SV +503' },
  { code: '+240', label: 'GQ +240' },
  { code: '+291', label: 'ER +291' },
  { code: '+372', label: 'EE +372' },
  { code: '+251', label: 'ET +251' },
  { code: '+500', label: 'FK +500' },
  { code: '+298', label: 'FO +298' },
  { code: '+679', label: 'FJ +679' },
  { code: '+358', label: 'FI +358' },
  { code: '+33', label: 'FR +33' },
  { code: '+594', label: 'GF +594' },
  { code: '+689', label: 'PF +689' },
  { code: '+241', label: 'GA +241' },
  { code: '+220', label: 'GM +220' },
  { code: '+995', label: 'GE +995' },
  { code: '+49', label: 'DE +49' },
  { code: '+233', label: 'GH +233' },
  { code: '+350', label: 'GI +350' },
  { code: '+30', label: 'GR +30' },
  { code: '+299', label: 'GL +299' },
  { code: '+1-473', label: 'GD +1-473' },
  { code: '+590', label: 'GP +590' },
  { code: '+1-671', label: 'GU +1-671' },
  { code: '+502', label: 'GT +502' },
  { code: '+44-1481', label: 'GG +44-1481' },
  { code: '+224', label: 'GN +224' },
  { code: '+245', label: 'GW +245' },
  { code: '+592', label: 'GY +592' },
  { code: '+509', label: 'HT +509' },
  { code: '+504', label: 'HN +504' },
  { code: '+852', label: 'HK +852' },
  { code: '+36', label: 'HU +36' },
  { code: '+354', label: 'IS +354' },
  { code: '+91', label: 'IN +91' },
  { code: '+62', label: 'ID +62' },
  { code: '+98', label: 'IR +98' },
  { code: '+964', label: 'IQ +964' },
  { code: '+353', label: 'IE +353' },
  { code: '+44-1624', label: 'IM +44-1624' },
  { code: '+972', label: 'IL +972' },
  { code: '+39', label: 'IT +39' },
  { code: '+225', label: 'CI +225' },
  { code: '+1-876', label: 'JM +1-876' },
  { code: '+81', label: 'JP +81' },
  { code: '+44-1534', label: 'JE +44-1534' },
  { code: '+962', label: 'JO +962' },
  { code: '+7', label: 'KZ +7' },
  { code: '+254', label: 'KE +254' },
  { code: '+686', label: 'KI +686' },
  { code: '+383', label: 'XK +383' },
  { code: '+965', label: 'KW +965' },
  { code: '+996', label: 'KG +996' },
  { code: '+856', label: 'LA +856' },
  { code: '+371', label: 'LV +371' },
  { code: '+961', label: 'LB +961' },
  { code: '+266', label: 'LS +266' },
  { code: '+231', label: 'LR +231' },
  { code: '+218', label: 'LY +218' },
  { code: '+423', label: 'LI +423' },
  { code: '+370', label: 'LT +370' },
  { code: '+352', label: 'LU +352' },
  { code: '+853', label: 'MO +853' },
  { code: '+389', label: 'MK +389' },
  { code: '+261', label: 'MG +261' },
  { code: '+265', label: 'MW +265' },
  { code: '+60', label: 'MY +60' },
  { code: '+960', label: 'MV +960' },
  { code: '+223', label: 'ML +223' },
  { code: '+356', label: 'MT +356' },
  { code: '+692', label: 'MH +692' },
  { code: '+596', label: 'MQ +596' },
  { code: '+222', label: 'MR +222' },
  { code: '+230', label: 'MU +230' },
  { code: '+262', label: 'YT +262' },
  { code: '+52', label: 'MX +52' },
  { code: '+691', label: 'FM +691' },
  { code: '+373', label: 'MD +373' },
  { code: '+377', label: 'MC +377' },
  { code: '+976', label: 'MN +976' },
  { code: '+382', label: 'ME +382' },
  { code: '+1-664', label: 'MS +1-664' },
  { code: '+212', label: 'MA +212' },
  { code: '+258', label: 'MZ +258' },
  { code: '+95', label: 'MM +95' },
  { code: '+264', label: 'NA +264' },
  { code: '+674', label: 'NR +674' },
  { code: '+977', label: 'NP +977' },
  { code: '+31', label: 'NL +31' },
  { code: '+687', label: 'NC +687' },
  { code: '+64', label: 'NZ +64' },
  { code: '+505', label: 'NI +505' },
  { code: '+227', label: 'NE +227' },
  { code: '+234', label: 'NG +234' },
  { code: '+683', label: 'NU +683' },
  { code: '+850', label: 'KP +850' },
  { code: '+1-670', label: 'MP +1-670' },
  { code: '+47', label: 'NO +47' },
  { code: '+968', label: 'OM +968' },
  { code: '+92', label: 'PK +92' },
  { code: '+680', label: 'PW +680' },
  { code: '+970', label: 'PS +970' },
  { code: '+507', label: 'PA +507' },
  { code: '+675', label: 'PG +675' },
  { code: '+595', label: 'PY +595' },
  { code: '+51', label: 'PE +51' },
  { code: '+63', label: 'PH +63' },
  { code: '+48', label: 'PL +48' },
  { code: '+351', label: 'PT +351' },
  { code: '+1-787', label: 'PR +1-787' },
  { code: '+974', label: 'QA +974' },
  { code: '+242', label: 'CG +242' },
  { code: '+262', label: 'RE +262' },
  { code: '+40', label: 'RO +40' },
  { code: '+7', label: 'RU +7' },
  { code: '+250', label: 'RW +250' },
  { code: '+590', label: 'BL +590' },
  { code: '+290', label: 'SH +290' },
  { code: '+1-869', label: 'KN +1-869' },
  { code: '+1-758', label: 'LC +1-758' },
  { code: '+590', label: 'MF +590' },
  { code: '+508', label: 'PM +508' },
  { code: '+1-784', label: 'VC +1-784' },
  { code: '+685', label: 'WS +685' },
  { code: '+378', label: 'SM +378' },
  { code: '+239', label: 'ST +239' },
  { code: '+966', label: 'SA +966' },
  { code: '+221', label: 'SN +221' },
  { code: '+381', label: 'RS +381' },
  { code: '+248', label: 'SC +248' },
  { code: '+232', label: 'SL +232' },
  { code: '+65', label: 'SG +65' },
  { code: '+1-721', label: 'SX +1-721' },
  { code: '+421', label: 'SK +421' },
  { code: '+386', label: 'SI +386' },
  { code: '+677', label: 'SB +677' },
  { code: '+252', label: 'SO +252' },
  { code: '+27', label: 'ZA +27' },
  { code: '+82', label: 'KR +82' },
  { code: '+211', label: 'SS +211' },
  { code: '+34', label: 'ES +34' },
  { code: '+94', label: 'LK +94' },
  { code: '+249', label: 'SD +249' },
  { code: '+597', label: 'SR +597' },
  { code: '+268', label: 'SZ +268' },
  { code: '+46', label: 'SE +46' },
  { code: '+41', label: 'CH +41' },
  { code: '+963', label: 'SY +963' },
  { code: '+886', label: 'TW +886' },
  { code: '+992', label: 'TJ +992' },
  { code: '+255', label: 'TZ +255' },
  { code: '+66', label: 'TH +66' },
  { code: '+670', label: 'TL +670' },
  { code: '+228', label: 'TG +228' },
  { code: '+690', label: 'TK +690' },
  { code: '+676', label: 'TO +676' },
  { code: '+1-868', label: 'TT +1-868' },
  { code: '+216', label: 'TN +216' },
  { code: '+90', label: 'TR +90' },
  { code: '+993', label: 'TM +993' },
  { code: '+1-649', label: 'TC +1-649' },
  { code: '+688', label: 'TV +688' },
  { code: '+1-340', label: 'VI +1-340' },
  { code: '+256', label: 'UG +256' },
  { code: '+380', label: 'UA +380' },
  { code: '+971', label: 'AE +971' },
  { code: '+44', label: 'GB +44' },
  { code: '+1', label: 'US +1' },
  { code: '+598', label: 'UY +598' },
  { code: '+998', label: 'UZ +998' },
  { code: '+678', label: 'VU +678' },
  { code: '+379', label: 'VA +379' },
  { code: '+58', label: 'VE +58' },
  { code: '+84', label: 'VN +84' },
  { code: '+681', label: 'WF +681' },
  { code: '+212', label: 'EH +212' },
  { code: '+967', label: 'YE +967' },
  { code: '+260', label: 'ZM +260' },
  { code: '+263', label: 'ZW +263' },
];

interface CountryCodeDropdownProps {
  value: string;
  onChange: (value: string) => void;
}

const CountryCodeDropdown = ({ value, onChange }: CountryCodeDropdownProps): JSX.Element => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 0 });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen || !dropdownRef.current) return;

    const updatePosition = () => {
      if (!dropdownRef.current) return;
      const rect = dropdownRef.current.getBoundingClientRect();
      setMenuPosition({
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  const selectedOption = countryCodeOptions.find((option) => option.code === value) || countryCodeOptions[0];

  return (
    <div className="relative w-28" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-11 w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#1A1A1A] shadow-sm transition-all focus:outline-none focus:ring-1 focus:ring-[#F05225]"
      >
        <span className="truncate">{selectedOption.label}</span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-[#6B7280] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          className="fixed z-[100] max-h-64 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white py-1 shadow-xl"
          style={{
            top: menuPosition.top,
            left: menuPosition.left,
            width: menuPosition.width,
          }}
        >
          {countryCodeOptions.map((option) => (
            <button
              key={option.label}
              type="button"
              onClick={() => {
                onChange(option.code);
                setIsOpen(false);
              }}
              className={`block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-orange-50 ${
                option.code === value ? 'bg-orange-100 text-[#F05225] font-medium' : 'text-[#1A1A1A]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default function SignupPage(): JSX.Element {
  const apiBaseUrl = (import.meta.env.VITE_API_URL || window.location.origin || '').replace(/\/$/, '');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [countryCode, setCountryCode] = useState<string>('+91');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [verificationCode, setVerificationCode] = useState<string>('');
  const [otpSessionId, setOtpSessionId] = useState<string>('');
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [isPhoneVerified, setIsPhoneVerified] = useState<boolean>(false);
  const [otpFeedback, setOtpFeedback] = useState<string>('');
  const [sendOtpLoading, setSendOtpLoading] = useState<boolean>(false);
  const [verifyOtpLoading, setVerifyOtpLoading] = useState<boolean>(false);
  const [signupLoading, setSignupLoading] = useState<boolean>(false);
  const [resendSeconds, setResendSeconds] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');
  
  const navigate = useNavigate();

  const digitsOnlyPhoneNumber = phoneNumber.replace(/\D/g, '');
  const canRequestOtp = Boolean(digitsOnlyPhoneNumber) && !sendOtpLoading && resendSeconds === 0;
  const canVerifyOtp = Boolean(verificationCode.trim()) && otpSent && !verifyOtpLoading;

  useEffect(() => {
    if (resendSeconds <= 0) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setResendSeconds((current) => (current > 0 ? current - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  useEffect(() => {
    setOtpSent(false);
    setIsPhoneVerified(false);
    setOtpSessionId('');
    setOtpFeedback('');
    setVerificationCode('');
    setResendSeconds(0);
  }, [countryCode, digitsOnlyPhoneNumber]);

  const handleSendOtp = async () => {
    try {
      setError(null);
      setOtpFeedback('');
      setSendOtpLoading(true);

      const response = await axios.post(`${apiBaseUrl}/api/auth/send-otp`, {
        countryCode,
        phoneNumber: digitsOnlyPhoneNumber,
      });

      setOtpSent(true);
      setIsPhoneVerified(false);
      setOtpSessionId('');
      setVerificationCode('');
      setOtpFeedback(response.data.message || 'OTP sent to your WhatsApp number');
      setResendSeconds(response.data.expiresInSeconds || 60);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || 'Failed to send OTP');
      } else {
        setError('Failed to send OTP');
      }
    } finally {
      setSendOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    try {
      setError(null);
      setOtpFeedback('');
      setVerifyOtpLoading(true);

      const response = await axios.post(`${apiBaseUrl}/api/auth/verify-otp`, {
        countryCode,
        phoneNumber: digitsOnlyPhoneNumber,
        otpCode: verificationCode.trim(),
      });

      setIsPhoneVerified(true);
      setOtpSessionId(response.data.otpSessionId);
      setOtpFeedback(response.data.message || 'Phone number verified successfully');
    } catch (err) {
      setIsPhoneVerified(false);
      setOtpSessionId('');
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || 'Failed to verify OTP');
      } else {
        setError('Failed to verify OTP');
      }
    } finally {
      setVerifyOtpLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isPhoneVerified || !otpSessionId) {
      setError('Please verify your phone number before creating the account');
      return;
    }

    try {
      setError(null);
      setSignupLoading(true);

      const response = await axios.post(`${apiBaseUrl}/api/auth/signup`, {
        name,
        email,
        countryCode,
        phoneNumber: digitsOnlyPhoneNumber,
        password,
        otpSessionId,
      });
      if (response.status === 201) {
        setSuccessMessage(response.data.alertMessage);
        setShowSuccessModal(true);
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 400) {
        setError(err.response.data.error);
      } else {
        setError('Error registering user. Please try again.');
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const handleModalClose = () => {
    setShowSuccessModal(false);
    navigate('/login');
  };

  return (
    <div className="fixed inset-0 bg-[#F3F4F6] flex overflow-hidden font-sans">

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={handleModalClose} />
          <div className="relative bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 animate-in zoom-in-95 duration-300">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-[#F05225] to-[#FBAF33] rounded-full blur-xl opacity-40 animate-pulse" />
                <div className="relative bg-gradient-to-r from-[#F05225] to-[#FBAF33] rounded-full p-4">
                  <CheckCircle2 className="w-12 h-12 text-white" strokeWidth={2.5} />
                </div>
              </div>
            </div>
            <div className="text-center mb-8">
              <h3 className="text-2xl font-bold text-[#1A1A1A] mb-3">Registration Successful!</h3>
              <p className="text-[#6B7280] text-base leading-relaxed">{successMessage}</p>
            </div>
            <Button
              onClick={handleModalClose}
              className="w-full bg-gradient-to-r from-[#F05225] to-[#FBAF33] hover:opacity-90 text-white font-bold h-12 rounded-xl text-sm transition-all shadow-lg"
            >
              Continue to Login
            </Button>
          </div>
        </div>
      )}

      {/* Left Side */}
      <div className="w-full lg:w-1/2 bg-[#F3F4F6] flex flex-col overflow-y-auto">

        {/* Mobile-only image */}
        <div className="block lg:hidden mx-8 mt-4 rounded-2xl overflow-hidden" style={{ height: '180px' }}>
          <img
            src={RobotImage}
            alt="Signup illustration"
            className="w-full h-full object-cover select-none"
            style={{ objectPosition: 'center 40%' }}
          />
        </div>

        {/* Centered form content */}
        <div className="flex flex-col justify-center flex-1 px-8 lg:px-16 py-8">

          {/* Logo - now above Sign Up heading */}
          <div className="flex items-center mb-6">
            <img src={InstaxbotLogo} alt="Logo" className="w-8 h-8 object-contain mr-3" />
            <h1 className="text-xl font-bold text-[#1A1A1A]">InstaX bot</h1>
          </div>

          <div className="mb-8">
            <h2 className="text-4xl font-bold text-[#1A1A1A] mb-2">Sign Up</h2>
            <p className="text-[#6B7280] text-sm">
              Already have an account?{' '}
              <Link to="/login" className="text-[#F05225] font-semibold hover:underline">
                Log in
              </Link>
            </p>
          </div>

          <form className="space-y-5 w-full max-w-md" onSubmit={handleSignUp}>
            <div className="space-y-1">
              <Label htmlFor="name" className="text-sm font-medium text-[#374151]">Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="enter the name"
                className="h-11 bg-white border border-[#E5E7EB] rounded-xl focus-visible:ring-1 focus-visible:ring-[#F05225] transition-all text-base shadow-sm"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="email" className="text-sm font-medium text-[#374151]">E-mail</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                className="h-11 bg-white border border-[#E5E7EB] rounded-xl focus-visible:ring-1 focus-visible:ring-[#F05225] transition-all text-base shadow-sm"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="phoneNumber" className="text-sm font-medium text-[#374151]">Phone Number</Label>
              <div className="flex gap-2">
                <CountryCodeDropdown value={countryCode} onChange={setCountryCode} />
                <Input
                  id="phoneNumber"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="Enter phone number"
                  className="h-11 flex-1 bg-white border border-[#E5E7EB] rounded-xl focus-visible:ring-1 focus-visible:ring-[#F05225] transition-all text-base shadow-sm"
                />
              </div>
              <Button
                type="button"
                onClick={handleSendOtp}
                disabled={!canRequestOtp}
                className="mt-3 h-10 w-full rounded-xl bg-white text-[#F05225] border border-[#F7B267] hover:bg-orange-50 disabled:opacity-60"
              >
                {sendOtpLoading ? 'Sending OTP...' : otpSent ? (resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : 'Resend OTP on WhatsApp') : 'Send OTP on WhatsApp'}
              </Button>
            </div>

            <div className="space-y-1">
              <Label htmlFor="code" className="text-sm font-medium text-[#374151]">Verification Code</Label>
              <div className="flex gap-2">
                <Input
                  id="code"
                  type="text"
                  value={verificationCode}
                  onChange={(e) => {
                    setVerificationCode(e.target.value);
                    setIsPhoneVerified(false);
                    setOtpSessionId('');
                  }}
                  placeholder="Enter Verification code"
                  className="h-11 bg-white border border-[#E5E7EB] rounded-xl focus-visible:ring-1 focus-visible:ring-[#F05225] transition-all text-base shadow-sm"
                />
                <Button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={!canVerifyOtp || isPhoneVerified}
                  className="h-11 rounded-xl bg-[#1A1A1A] px-4 text-white hover:opacity-90 disabled:opacity-60"
                >
                  {verifyOtpLoading ? 'Verifying...' : isPhoneVerified ? 'Verified' : 'Verify'}
                </Button>
              </div>
              {otpFeedback && (
                <p className={`text-xs font-medium ${isPhoneVerified ? 'text-green-600' : 'text-[#6B7280]'}`}>
                  {otpFeedback}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="password" className="text-sm font-medium text-[#374151]">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="@#*%"
                  className="h-11 bg-white border border-[#E5E7EB] rounded-xl focus-visible:ring-1 focus-visible:ring-[#F05225] pr-12 transition-all text-base shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#4B5563]"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <p className="text-red-500 text-xs font-medium">{error}</p>}

            <Button
              type="submit"
              disabled={signupLoading || !isPhoneVerified}
              className="w-full bg-gradient-to-r from-[#E8341A] to-[#F5A623] hover:opacity-90 text-white font-bold h-12 rounded-xl text-sm transition-all shadow-sm border-none"
            >
              {signupLoading ? 'Creating account...' : 'Create account'}
            </Button>
          </form>
        </div>

        {/* Footer - bottom */}
        <div className="flex justify-center pb-6 px-8">
          <div className="flex items-center space-x-4 text-[11px] font-semibold text-[#9CA3AF]">
            <Link to="/frontterms" className="hover:text-[#F05225] transition-colors">
              Terms & Conditions
            </Link>
            <span className="w-1 h-1 bg-[#D1D5DB] rounded-full"></span>
            <Link to="/frontpolicy" className="hover:text-[#F05225] transition-colors">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>

      {/* Right Side - Image with rounded corners (Desktop only) */}
      <div className="hidden lg:block lg:w-1/2 p-4 pl-0">
        <div className="h-full w-full overflow-hidden rounded-[28px]">
          <img
            src={RobotImage}
            alt="Signup illustration"
            className="w-full h-full object-cover select-none"
          />
        </div>
      </div>

    </div>
  );
}

