import { useState } from "react";
import {
  Bot,
  MessageSquareText,
  FileText,
  Link2,
  Truck,
  CreditCard,
  Layers,
  UserCircle,
  Key,
  Settings,
  Instagram,
  Package,
  Menu,
  X,
  ShieldCheck,
  ReceiptText,
  Network,
} from "lucide-react";


import Frontpage from "./Embed";
import WebsiteURLConfiguration from "./WebsiteUrlConfiguration";
import ShippingPage from "./ShippingPage";
import RazorpayConnect from "./RazorpayConnect";
import Templates from "./Templates";
import TemplateMessage from "./TemplateMessage";
import IcebreakersTemplate from "./IcebreakersTemplate";
import Systemmenus from "./Systemmenus";
import InstaxbotRagDashboard from "./InstaxbotRagDashboard";
import ApiKeyDashboard from "./ApiKeyDashboard";
import AccountProfile from "./AccountProfile";
import EcommerceProductTemplate from "./EcommerceProductTemplate";
import TermsAndConditions from "./Terms&condition";
import PrivacyPolicy from "./Policy";

import { FlowStudio } from "./FlowStudio";

interface SettingItem {
  icon: React.ElementType;
  title: string;
  description: string;
  key: string;
  component: React.ComponentType;
  mobileOnly?: boolean;
}

interface SettingSection {
  label: string;
  items: SettingItem[];
}

const sections: SettingSection[] = [
  
  {
    label: "Commerce",
    items: [
      {
        icon: Link2,
        title: "Website URL Configuration",
        description: "Connect your Shopify or WooCommerce store",
        key: "website-url-configuration",
        component: WebsiteURLConfiguration,
      },
      {
        icon: Truck,
        title: "Shipping Settings",
        description: "Manage shipping methods and rates",
        key: "shipping-setting",
        component: ShippingPage,
      },
      {
        icon: CreditCard,
        title: "Razorpay Connect",
        description: "Payment gateway integration",
        key: "razorpay_connect",
        component: RazorpayConnect,
      },
    ],
  },
  {
    label: "Product",
    items: [
      {
        icon: Package,
        title: "Product Template",
        description: "Configure your ecommerce product templates",
        key: "ecommerce-product-template",
        component: EcommerceProductTemplate,
      },
    ],
  },
  {
    label: "Instagram",
    items: [
      {
        icon: Instagram,
        title: "Manage Connected Account",
        description: "View and manage your connected Instagram account",
        key: "embed",
        component: Frontpage,
      },
    ],
  },
  {
    label: "Messaging",
    items: [
      {
        icon: Network,
        title: "Flow Studio",
        description: "Configure visual chatbot workflows",
        key: "flow-studio",
        component: FlowStudio,
      },
      {
        icon: Layers,
        title: "Templates",
        description: "Welcome and product message templates",
        key: "templates",
        component: Templates,
      },
      {
        icon: MessageSquareText,
        title: "Template Message",
        description: "Configure automated message templates",
        key: "template_message",
        component: TemplateMessage,
      },
      {
        icon: FileText,
        title: "Icebreaker Configuration",
        description: "Set up conversation starters",
        key: "icebreakers-template",
        component: IcebreakersTemplate,
      },
      {
        icon: Settings,
        title: "Persistent Menu",
        description: "Configure bot system menu options",
        key: "systemmenus",
        component: Systemmenus,
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        icon: Bot,
        title: "RAG Dashboard",
        description: "Test & manage your RAG pipeline",
        key: "instaxbot-rag",
        component: InstaxbotRagDashboard,
      },
      {
        icon: Key,
        title: "API Key",
        description: "Manage your API access keys",
        key: "apikeydashboard",
        component: ApiKeyDashboard,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        icon: UserCircle,
        title: "Account Profile",
        description: "Manage your profile and business info",
        key: "accountprofile",
        component: AccountProfile,
      },
    ],
  },
  {
    label: "Legal",
    items: [
      {
        icon: ShieldCheck,
        title: "Terms & Condition",
        description: "Read our terms and conditions",
        key: "terms",
        component: TermsAndConditions,
        mobileOnly: true,
      },
      {
        icon: ReceiptText,
        title: "Privacy Policy",
        description: "Read our privacy policy",
        key: "policy",
        component: PrivacyPolicy,
        mobileOnly: true,
      },
    ],
  },
];

const allItems = sections.flatMap((s) => s.items);

function SidebarNav({
  activeKey,
  onSelect,
  mobileView = false,
}: {
  activeKey: string;
  onSelect: (key: string) => void;
  mobileView?: boolean;
}) {
  return (
    <nav className="py-3">
      {sections.map((section) => {
        // Filter out mobileOnly items when rendering the desktop sidebar
        const visibleItems = mobileView
          ? section.items
          : section.items.filter((item) => !item.mobileOnly);

        if (visibleItems.length === 0) return null;

        return (
          <div key={section.label} className="mb-1">
            <p className="text-[10px] font-semibold text-gray-300 uppercase tracking-widest px-5 py-2">
              {section.label}
            </p>
            {visibleItems.map((item) => {
              const isActive = activeKey === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => onSelect(item.key)}
                  className={`ui-module-list-item ${
                    isActive
                      ? "ui-module-list-item-active"
                      : ""
                  }`}
                >
                  <div
                    className="ui-module-icon-badge"
                  >
                    <item.icon
                      className={`w-4 h-4 ${
                        isActive ? "text-[#E87028]" : "text-gray-400"
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium leading-tight truncate ${
                        isActive ? "text-[#E87028]" : "text-gray-700"
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-[11px] text-gray-400 truncate mt-0.5">
                      {item.description}
                    </p>
                  </div>
                  {isActive && (
                    <div className="flex-shrink-0 w-2 h-2 rounded-full bg-[#E87028]" />
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

export default function Setting() {
  const [activeKey, setActiveKey] = useState<string>(allItems[0].key);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hideSettingsSidebar, setHideSettingsSidebar] = useState(false);

  const activeItem = allItems.find((i) => i.key === activeKey) ?? allItems[0];
  const ActiveComponent = activeItem.component;

  const handleSelect = (key: string) => {
    setActiveKey(key);
    setDrawerOpen(false);
    setHideSettingsSidebar(false); // Reset sidebar visibility on tab change
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-gray-50">

      {/* ── Mobile Top Header (hidden on md+) ── */}
      <header className="md:hidden flex items-center justify-between bg-white border-b border-gray-100 px-4 py-3 flex-shrink-0">
        <h1 className="text-base font-semibold text-gray-800">Settings</h1>
        <button
          onClick={() => setDrawerOpen(true)}
          className="w-9 h-9 flex items-center justify-center rounded-lg bg-gray-100 hover:bg-orange-50 transition-colors"
        >
          <Menu className="w-5 h-5 text-gray-600" />
        </button>
      </header>

      {/* ── Mobile Drawer Overlay ── */}
      {drawerOpen && (
        <div
          className="md:hidden fixed top-[57px] left-0 right-0 bottom-0 z-40 bg-black/40 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* ── Mobile Drawer ── */}
      <div
        className={`md:hidden fixed top-[57px] left-0 z-50 w-[260px] bg-white shadow-xl transform transition-transform duration-300 ease-in-out overflow-y-auto ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ height: "calc(100% - 57px - 80px)", paddingBottom: "12px" }}
      >
        <div className="flex items-center justify-end px-5 pt-3 pb-2">
          <button
            onClick={() => setDrawerOpen(false)}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 hover:bg-orange-50 transition-colors"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>
        {/* mobileView=true → shows Terms & Privacy too */}
        <SidebarNav activeKey={activeKey} onSelect={handleSelect} mobileView={true} />
      </div>

      {/* ── Desktop Layout (hidden on mobile) ── */}
      <div className="hidden md:flex flex-1 min-h-0">
        {/* Desktop Sidebar — mobileView=false → hides Terms & Privacy */}
        <aside className={`flex-shrink-0 bg-white border-r border-gray-100 overflow-y-auto transition-all duration-300 ${
          hideSettingsSidebar ? "w-0 opacity-0 pointer-events-none" : "w-[260px]"
        }`}>
          <SidebarNav activeKey={activeKey} onSelect={handleSelect} mobileView={false} />
        </aside>

        {/* Desktop Content Panel */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          {activeKey === "flow-studio" ? (
            // @ts-ignore
            <ActiveComponent onToggleSidebar={setHideSettingsSidebar} />
          ) : (
            <ActiveComponent />
          )}
        </main>
      </div>

      {/* ── Mobile Content (shown below header on mobile) ── */}
      <div className="md:hidden flex-1 overflow-y-auto pb-24">
        <ActiveComponent />
      </div>
    </div>
  );
}

