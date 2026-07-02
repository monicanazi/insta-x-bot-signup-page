import { useState } from 'react';
import { BrowserRouter as Router, Route, Routes, useLocation, Navigate } from 'react-router-dom';
import InstallPrompt from './components/InstallPrompt';
import Login from './Services/Login';
import Signup from './Services/Signup';
import Dashboard from './pages/Dashboard';
import LiveChat from './pages/Livechat';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Profile from './pages/Profile';
import TermsAndConditions from './pages/Terms&condition';
import PrivacyPolicy from './pages/Policy';
import FrontPrivacyPolicy from './pages/FPolicy';
import FrontTermsAndConditions from './pages/FrontTerms&conditions';
import Frontpage from './pages/Embed';
import FileUpload from './pages/FileUpload';
import Templates from './pages/Templates';
import ProductTemplate from './pages/ProductTemplate';
import EcommerceProductTemplate from './pages/EcommerceProductTemplate';
import ProductTypeTemplate from './pages/ProductTypeTemplate';
import ProductDetailsTemplate from './pages/ProductDetailsTemplate';
import IcebreakersTemplate from './pages/IcebreakersTemplate';
import ProtectedRoute from './components/ProtectedRoute';
import WebsiteURLConfiguration from './pages/WebsiteUrlConfiguration'
import AdminPage from './pages/AdminPage'
import CartPage from './pages/CartPage'
import CartPageSize from './pages/CartPageSize'
import ProductInventory from './pages/ProductInventory'
import ProductInventorySize from './pages/ProductInventorySize'
import ShippingPage from './pages/ShippingPage'
import ProductCatalog from './pages/ProductCatalog'
import ProductCatalogSize from './pages/ProductCatalogSize'
import CommentsContainer from './pages/CommentsContainer'
import TemplateMessage from './pages/TemplateMessage'
import RazorpayConnect from './pages/RazorpayConnect'
import Printing from './pages/Printing'
import Packing from './pages/Packing'
import Holding from './pages/Holding'
import Order from './pages/Order'
import Tracking from './pages/Tracking'
import Welcomepage from './pages/Welcomepage'
import Chatflowwelcomemessage from './pages/Chatflowwelcomemessage'
import Systemmenus from './pages/Systemmenus'
import AllCommentsAutomation from './pages/AllCommentsAutomation'
import Setting from './pages/Setting'
import AccountProfile from './pages/AccountProfile'
import Status from './pages/Status'
import ApiKeyDashboard from './pages/ApiKeyDashboard'
import DashboardNotification from './pages/DashboardNotification'
import Fullfillment from './pages/Fullfillment'
import ViewportFix from './components/ViewportFix';
import { getWithExpiry, clearStorage } from './utils/storage';
import Moderationcommentslist from './pages/Moderationcommentslist';
import Analytics from "./pages/Analytics";
import Billing from './pages/Billing';
import InstaxbotRagDashboard from './pages/InstaxbotRagDashboard';
import { ExpiredWall } from './components/ExpiredWall';
import { FeatureGate } from './components/FeatureGate';
import { FlowStudio } from './pages/FlowStudio';


import axios from 'axios';

// ─── GLOBAL FETCH PATCH ────────────────────────────────────────────────────────
// Transparently intercepts all frontend window.fetch requests to the API and 
// injects the Bearer JWT token automatically if it exists in local storage.
const originalFetch = window.fetch;
window.fetch = async function (input, init) {
  const url = typeof input === 'string' ? input : (input as Request).url || '';
  const isBackendRoute = url.includes('/api/') ||
    url.includes('/orderroute/') ||
    url.includes('/trackingroute/') ||
    url.includes('/systemmenusroute/') ||
    url.includes('/uploadmediaRoutes/');

  if (isBackendRoute) {
    const token = localStorage.getItem('token');
    if (token) {
      init = init || {};
      const headers = new Headers(init.headers || {});
      if (!headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      init.headers = headers;
    }
  }
  return originalFetch.call(this, input, init);
};

// ─── GLOBAL AXIOS INTERCEPTOR ──────────────────────────────────────────────────
// Automatically injects the Authorization Bearer JWT token if it exists.
axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Automatically catches subscription expired codes (403 SUBSCRIPTION_EXPIRED)
// and updates the local state cache to immediately display the ExpiredWall.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 403) {
      const code = error.response.data?.code;
      if (code === 'SUBSCRIPTION_EXPIRED') {
        localStorage.setItem('subscriptionStatus', 'expired');
        window.location.reload();
      }
    }
    return Promise.reject(error);
  }
);


function HomeRedirect() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('sso_username') && params.get('sso_key')) {
    clearStorage();
  }

  const token = getWithExpiry('token');
  const isAdmin = getWithExpiry('isAdmin');

  if (token) {
    const redirectTarget = params.get('redirect');
    if (redirectTarget === 'comments') {
      return <Navigate to="/comments_chat" replace />;
    }

    const isEmbedded = params.get('embed') === 'true' || localStorage.getItem('is_embedded') === 'true' || localStorage.getItem('isEmbed') === 'true';
    if (isEmbedded) {
      return <Navigate to="/live-chat" replace />;
    }

    return isAdmin === 'true'
      ? <Navigate to="/admin" replace />
      : <Navigate to="/dashboard" replace />;
  }

  return <Login />;
}

function AppContent() {
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const params = new URLSearchParams(window.location.search);
  if (params.get('sso_username') && params.get('sso_key')) {
    clearStorage();
  }

  if (params.get('embed') === 'true') {
    localStorage.setItem('is_embedded', 'true');
    localStorage.setItem('isEmbed', 'true');
  } else if (params.get('embed') === 'false') {
    localStorage.removeItem('is_embedded');
    localStorage.removeItem('isEmbed');
  }

  const isLoginPage = ['/login', '/', '/signup', '/frontpolicy', '/frontterms', '/admin', '/cart', '/productcatalog', '/cartsize', '/productcatalogsize', '/dashboardnotification'].includes(location.pathname);
  const isEmbedded = params.get('embed') === 'true' || localStorage.getItem('is_embedded') === 'true' || localStorage.getItem('isEmbed') === 'true';

  const handleToggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  return (
    <div className={`flex h-screen bg-white ${isEmbedded ? 'embedded-mode' : ''}`}>
      {/* Show Sidebar only if it's not the login/signup page and not embedded */}
      {!isLoginPage && !isEmbedded && <Sidebar isOpen={isSidebarOpen} onToggle={handleToggleSidebar} />}

      <div className="flex flex-col flex-1">
        {!isLoginPage && !isEmbedded && <Header onToggleSidebar={handleToggleSidebar} />}
        <main className={`flex-1 ${(isLoginPage || isEmbedded) ? 'w-full' : ''} overflow-auto`}>
          <ExpiredWall>
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/terms" element={<TermsAndConditions />} />
              <Route path="/policy" element={<PrivacyPolicy />} />
              <Route path="/frontpolicy" element={<FrontPrivacyPolicy />} />
              <Route path="/frontterms" element={<FrontTermsAndConditions />} />
              <Route
                path="/cart"
                element={<CartPage />}
              />
              <Route
                path="/cartsize"
                element={<CartPageSize />}
              />

              <Route
                path="/admin"
                element={<ProtectedRoute element={<AdminPage />} />}
              />
              <Route
                path="/dashboard"
                element={<ProtectedRoute element={<Dashboard />} />}
              />
              <Route
                path="/live-chat"
                element={<ProtectedRoute element={<FeatureGate feature="liveChat"><LiveChat /></FeatureGate>} />}
              />
              <Route
                path="/profile"
                element={<ProtectedRoute element={<Profile />} />}
              />
              <Route
                path="/upload"
                element={<ProtectedRoute element={<FileUpload />} />}
              />
              <Route
                path="/embed"
                element={<ProtectedRoute element={<Frontpage />} />}
              />
              <Route
                path="/templates"
                element={<ProtectedRoute element={<FeatureGate feature="templateMessages"><Templates /></FeatureGate>} />}
              />
              <Route
                path="/product-template"
                element={<ProtectedRoute element={<ProductTemplate />} />}
              />

              <Route
                path="/ecommerce-product-template"
                element={<ProtectedRoute element={<EcommerceProductTemplate />} />}
              />
              <Route
                path="/product-type-template"
                element={<ProtectedRoute element={<ProductTypeTemplate />} />}
              />
              <Route
                path="/product-details-template"
                element={<ProtectedRoute element={<ProductDetailsTemplate />} />}
              />
              <Route
                path="/dashboardnotification"
                element={<ProtectedRoute element={<DashboardNotification />} />}
              />

              <Route
                path="/apikeydashboard"
                element={<ProtectedRoute element={<FeatureGate feature="apiAccess"><ApiKeyDashboard /></FeatureGate>} />}
              />

              <Route
                path="/analytics"
                element={<FeatureGate feature="analytics"><Analytics /></FeatureGate>} />

              <Route
                path="/billing"
                element={<ProtectedRoute element={<Billing />} />}
              />
              <Route
                path="/flow-studio"
                element={<ProtectedRoute element={<FlowStudio />} />}
              />

              <Route
                path="/website-url-configuration"
                element={<ProtectedRoute element={<WebsiteURLConfiguration />} />}
              />
              <Route
                path="/policy"
                element={<ProtectedRoute element={<PrivacyPolicy />} />}
              />
              <Route
                path="/terms"
                element={<ProtectedRoute element={<TermsAndConditions />} />}
              />
              <Route
                path="/icebreakers-template"
                element={<ProtectedRoute element={<IcebreakersTemplate />} />}
              />
              <Route
                path="/product-inventory"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><ProductInventory /></FeatureGate>} />}
              />
              <Route
                path="/product-inventory-size"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><ProductInventorySize /></FeatureGate>} />}
              />
              <Route
                path="/template_message"
                element={<ProtectedRoute element={<FeatureGate feature="templateMessages"><TemplateMessage /></FeatureGate>} />}
              />
              <Route
                path="/printing"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><Printing /></FeatureGate>} />}
              />
              <Route
                path="/packing"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><Packing /></FeatureGate>} />}
              />
              <Route
                path="/holding"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><Holding /></FeatureGate>} />}
              />
              <Route
                path="/order"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><Order /></FeatureGate>} />}
              />
              <Route
                path="/tracking"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><Tracking /></FeatureGate>} />}
              />
              <Route
                path="/accountprofile"
                element={<ProtectedRoute element={<AccountProfile />} />}
              />
              <Route
                path="/status"
                element={<ProtectedRoute element={<Status />} />}
              />
              <Route
                path="/fullfillment"
                element={<ProtectedRoute element={<FeatureGate feature="productCatalog"><Fullfillment /></FeatureGate>} />}
              />
              <Route
                path="/welcomepage"
                element={<ProtectedRoute element={<FeatureGate feature="aiAgent"><Welcomepage /></FeatureGate>} />}
              />
              <Route
                path="/chatflowwelcomemessage"
                element={<ProtectedRoute element={<FeatureGate feature="aiAgent"><Chatflowwelcomemessage /></FeatureGate>} />}
              />
              <Route
                path="/systemmenus"
                element={<ProtectedRoute element={<FeatureGate feature="liveChat"><Systemmenus /></FeatureGate>} />}
              />
              <Route
                path="/setting"
                element={<ProtectedRoute element={<Setting />} />}
              />
              <Route
                path="/productcatalog"
                element={<ProtectedRoute
                  element={<ProductCatalog />}
                  bypassTokenCheck={true}
                />}
              />
              <Route
                path="/productcatalogsize"
                element={<ProtectedRoute
                  element={<ProductCatalogSize />}
                  bypassTokenCheck={true}
                />}
              />

              <Route
                path="/comments_chat"
                element={<ProtectedRoute element={<FeatureGate feature="liveChat"><CommentsContainer /></FeatureGate>} />}
              />

              <Route
                path="/shipping-setting"
                element={<ProtectedRoute element={<ShippingPage />} />}
              />

              <Route
                path="/razorpay_connect"
                element={<ProtectedRoute element={<RazorpayConnect />} />}
              />
              <Route
                path="/allcomments_automation"
                element={<ProtectedRoute element={<FeatureGate feature="commentAutomation"><AllCommentsAutomation /></FeatureGate>} />}
              />
              <Route
                path="/moderationcommentslist"
                element={<ProtectedRoute element={<FeatureGate feature="commentAutomation"><Moderationcommentslist /></FeatureGate>} />}
              />
              <Route
                path="/instaxbot-rag"
                element={<ProtectedRoute element={<InstaxbotRagDashboard />} />}
              />
            </Routes>
          </ExpiredWall>
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <Router>
      <InstallPrompt />
      <ViewportFix />
      <AppContent />
    </Router>
  );
}


export default App;

