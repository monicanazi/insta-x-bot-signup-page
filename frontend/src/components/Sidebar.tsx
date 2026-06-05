import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Home,
  ReceiptText,
  MessageCircle,
  MessageSquareDot,
  ChevronLeft,
  CircleUserRound,
  Boxes,
  ShieldCheck,
  X,
  Settings,
  MessageSquareMore,
  Truck,
  Zap,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import instaxbotLogo from "../assets/Instaxbot_Logo2.jpeg";
import chatLogo from "../assets/mass.logo.png";
import { getPlanLabel } from "@/utils/planAccess";

// ─── Types ───────────────────────────────────────────────────────────────────
interface NavItem {
  name: string;
  icon: React.ComponentType<any>;
  path: string;
  children?: NavItem[];
  locked?: boolean;
}

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────
export default function Sidebar({ isOpen: isOpenProp, onToggle }: SidebarProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [hoveredSubMenu, setHoveredSubMenu] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<string>("Pro");

  const scrollRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const lastScrollY = useRef(0);

  const location = useLocation();
  const navigate = useNavigate();

  const isOpen = isMobile ? isOpenProp : isHovering;
  const type = localStorage.getItem("type");
  const tenentId = localStorage.getItem("tenentid");

  const [isInstagramConnected, setIsInstagramConnected] = useState<boolean>(
    () => localStorage.getItem("instagramConnected") === "true"
  );

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;
        const res = await fetch("https://enable-duckbill-lushly.ngrok-free.dev/api/instagram_authroute/status", {
          headers: {
            "Authorization": `Bearer ${token}`,
            "ngrok-skip-browser-warning": "true"
          }
        });
        const data = await res.json();
        if (data && typeof data.connected === 'boolean') {
          setIsInstagramConnected(data.connected);
          localStorage.setItem("instagramConnected", String(data.connected));
        }
      } catch (error) {
        console.error("Error checking Instagram status in sidebar:", error);
      }
    };

    checkStatus();

    const handleStatusChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ connected: boolean }>;
      if (customEvent && customEvent.detail && typeof customEvent.detail.connected === 'boolean') {
        setIsInstagramConnected(customEvent.detail.connected);
      } else {
        const connectedVal = localStorage.getItem("instagramConnected") === "true";
        setIsInstagramConnected(connectedVal);
      }
    };

    window.addEventListener("instagram-status-changed", handleStatusChange);
    window.addEventListener("storage", handleStatusChange);

    return () => {
      window.removeEventListener("instagram-status-changed", handleStatusChange);
      window.removeEventListener("storage", handleStatusChange);
    };
  }, []);

  const getTenantPlan = () => {
    try {
      const sessionPlan = localStorage.getItem("plan");
      if (sessionPlan) return getPlanLabel(sessionPlan);

      const savedPlans = localStorage.getItem("adminPlanOverrides");
      if (!savedPlans || !tenentId) return "Pro";
      const parsedPlans = JSON.parse(savedPlans);
      return getPlanLabel(parsedPlans[tenentId] || "Pro");
    } catch (error) {
      console.error("Error reading admin plan overrides:", error);
      return "Pro";
    }
  };

  // ── responsive detection ──────────────────────────────────────────────────
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    setCurrentPlan(getTenantPlan());

    const syncPlan = (event?: Event) => {
      if (event instanceof CustomEvent) {
        const detail = event.detail as { tenentId?: string; plan?: string } | undefined;
        if (detail?.tenentId && detail.tenentId === tenentId && detail.plan) {
          setCurrentPlan(getPlanLabel(detail.plan));
          return;
        }
      }
      setCurrentPlan(getTenantPlan());
    };

    window.addEventListener("admin-plan-updated", syncPlan as EventListener);
    window.addEventListener("storage", syncPlan);

    return () => {
      window.removeEventListener("admin-plan-updated", syncPlan as EventListener);
      window.removeEventListener("storage", syncPlan);
    };
  }, [tenentId]);

  // ── clear hover submenu on collapse ──────────────────────────────────────
  useEffect(() => {
    if (!isMobile && !isHovering) setHoveredSubMenu(null);
  }, [isHovering, isMobile]);

  // ── restore scroll ────────────────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => {
      const saved = sessionStorage.getItem("sidebarScrollPosition");
      if (saved && scrollRef.current) scrollRef.current.scrollTop = parseInt(saved, 10);
    }, 100);
    return () => clearTimeout(t);
  }, [location.pathname]);

  // ── auto-expand active parent ─────────────────────────────────────────────
  useEffect(() => {
    const activeParent = getNavItems().find(item =>
      item.children?.some(child => child.path === location.pathname)
    );
    if (activeParent && !expandedMenus.includes(activeParent.name)) {
      setExpandedMenus(prev => [...prev, activeParent.name]);
    }
  }, [location.pathname]);

  // ── mobile hide/show on scroll ────────────────────────────────────────────
  useEffect(() => {
    if (!isMobile) {
      setHidden(false);
      return;
    }

    const scrollElement = document.querySelector("main");
    const scrollTarget: HTMLElement | Window = scrollElement instanceof HTMLElement ? scrollElement : window;
    const getScrollTop = () =>
      scrollTarget instanceof Window ? window.scrollY : scrollTarget.scrollTop;

    let ticking = false;

    lastScrollY.current = getScrollTop();
    setHidden(false);

    const updateVisibility = () => {
      const currentY = getScrollTop();
      const delta = currentY - lastScrollY.current;

      if (currentY <= 12) {
        setHidden(false);
      } else if (delta > 8) {
        setHidden(true);
      } else if (delta < -8) {
        setHidden(false);
      }

      lastScrollY.current = currentY;
      ticking = false;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateVisibility);
    };

    scrollTarget.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      scrollTarget.removeEventListener("scroll", onScroll);
    };
  }, [isMobile, location.pathname]);

  // ── helpers ───────────────────────────────────────────────────────────────
  const handleScroll = () => {
    if (scrollRef.current)
      sessionStorage.setItem("sidebarScrollPosition", scrollRef.current.scrollTop.toString());
  };

  const handleMouseEnter = () => { if (!isMobile) setIsHovering(true); };
  const handleMouseLeave = () => { if (!isMobile) setIsHovering(false); };

  const toggleSubMenu = (name: string) => {
    if (!isOpen) return;
    setExpandedMenus(prev =>
      prev.includes(name) ? prev.filter(i => i !== name) : [...prev, name]
    );
  };

  const handleNavClick = () => {
    if (scrollRef.current)
      sessionStorage.setItem("sidebarScrollPosition", scrollRef.current.scrollTop.toString());
    if (isMobile) onToggle();
  };

  // ── nav data ──────────────────────────────────────────────────────────────
  const getNavItems = (): NavItem[] => {
    const isFreePlan = currentPlan === "Free";
    const items: NavItem[] = [
      { name: "Dashboard", icon: Home, path: "/dashboard" },
      { name: "Live Chat", icon: MessageCircle, path: "/live-chat", locked: !isInstagramConnected },
      { name: "Comments Chat", icon: MessageSquareDot, path: "/comments_chat", locked: !isInstagramConnected },
      { name: "Instagram Automation", icon: MessageSquareMore, path: "/allcomments_automation", locked: !isInstagramConnected },
      { name: "Products", icon: Boxes, path: "/product-inventory", locked: isFreePlan },
      { name: "Fullfillment", icon: Truck, path: "/fullfillment", locked: isFreePlan },
      { name: "Setting", icon: Settings, path: "/setting" },
    ];
    if (type === "size-variation") {
      const idx = items.findIndex(i => i.name === "Products");
      if (idx !== -1) items[idx] = { name: "Products", icon: Boxes, path: "/product-inventory-size", locked: isFreePlan };
    }
    return items;
  };

  const mobileNavItems = [
    { name: "Home", icon: Home, path: "/dashboard" },
    { name: "Auto", icon: Zap, path: "/allcomments_automation", locked: !isInstagramConnected },
    { name: "Chat", icon: MessageCircle, path: "/live-chat", locked: !isInstagramConnected },
    { name: "Fullfillment", icon: Truck, path: "/fullfillment", locked: currentPlan === "Free" },
    {
      name: "Store",
      icon: Boxes,
      path: type === "size-variation" ? "/product-inventory-size" : "/product-inventory",
      locked: currentPlan === "Free",
    },
  ];

  const bottomNavItems: NavItem[] = [
    { name: "Terms & Condition", icon: ShieldCheck, path: "/terms" },
    { name: "Privacy Policy", icon: ReceiptText, path: "/policy" },
    { name: "My Profile", icon: CircleUserRound, path: "/profile" },
  ];

  const activeIndex = mobileNavItems.findIndex(item => location.pathname.includes(item.path));

  // ── render nav items (sidebar) ────────────────────────────────────────────
  const renderNavItems = (items: NavItem[]) =>
    items.map((item) => {
      const isChildActive = item.children?.some(child => location.pathname === child.path);
      const isParentActive = location.pathname === item.path || isChildActive;
      const IconComponent = item.icon;
      const hasChildren = item.children && item.children.length > 0;
      const isExpanded = expandedMenus.includes(item.name);
      const isSubmenuVisible = isExpanded || (isOpen && hoveredSubMenu === item.name);
      const isLocked = Boolean(item.locked);
      const activeBg = "bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701]";

      return (
        <div
          key={item.name}
          className="relative group"
          onMouseEnter={() => { if (isOpen && !isMobile && hasChildren) setHoveredSubMenu(item.name); }}
          onMouseLeave={() => { if (isOpen && !isMobile && hasChildren) setHoveredSubMenu(null); }}
        >
          <Link
            to={item.path}
            className={`
              flex items-center rounded-xl transition-all duration-200
              ${isLocked
                ? "text-gray-400 bg-gray-50 pointer-events-none opacity-60 cursor-not-allowed"
                : isParentActive
                  ? `${activeBg} shadow-sm`
                  : "text-gray-600 hover:bg-orange-50 hover:text-[#E86C15]"}
              ${isOpen ? "justify-start px-3 py-2.5 mb-0.5" : "justify-center p-3 mb-0.5 mx-auto w-12 h-12"}
            `}
            onClick={() => {
              if (hasChildren && isOpen) toggleSubMenu(item.name);
              handleNavClick();
            }}
          >
            <IconComponent
              className={`flex-shrink-0 ${isOpen ? "h-6 w-6" : "h-7 w-7"} ${isLocked ? "text-gray-400" : isParentActive ? "text-white" : "text-current"}`}
            />
            {isOpen && (
              <span className={`ml-3 text-sm font-medium whitespace-nowrap truncate ${isLocked ? "text-gray-400" : isParentActive ? "text-white" : ""}`}>
                {item.name}
              </span>
            )}
            {isOpen && isLocked && (
              <Lock className="ml-auto h-4 w-4 text-[#fb923c]" />
            )}
          </Link>

          {hasChildren && isSubmenuVisible && (
            <div className="ml-4 pl-3 border-l-2 border-orange-200 space-y-0.5 mb-1">
              {item.children!.map((child) => {
                const isChildItemActive = location.pathname === child.path;
                return (
                  <Link
                    key={child.name}
                    to={child.path}
                    onClick={handleNavClick}
                    className={`
                      flex items-center w-full rounded-lg px-2 py-1.5 text-sm transition-colors duration-200
                      ${isChildItemActive
                        ? "text-[#E86C15] font-medium bg-orange-100"
                        : "text-gray-600 hover:text-[#E86C15] hover:bg-gray-50"
                      }
                    `}
                  >
                    <child.icon className="h-4 w-4 mr-2 opacity-70" />
                    <span className="truncate">{child.name}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {!isOpen && !isMobile && (
            <div className="absolute left-full ml-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap z-50 shadow-lg">
              {item.name}
              <div className="absolute top-1/2 left-0 transform -translate-y-1/2 -translate-x-1 w-2 h-2 bg-gray-900 rotate-45" />
            </div>
          )}
        </div>
      );
    });

  // ── Mobile Drawer ─────────────────────────────────────────────────────────
  const MobileDrawer = () => (
    <>
      {isOpenProp && (
        <div className="fixed inset-0 z-[10000] flex md:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={onToggle} />
          <div className="relative flex flex-col w-72 max-w-[85vw] bg-white h-screen shadow-2xl overflow-hidden transform transition-transform duration-300 ease-in-out">
            <div className="flex justify-between items-center h-16 px-4 border-b border-gray-100 flex-shrink-0 bg-white">
              <div className="flex items-center gap-2">
                <img src={instaxbotLogo} alt="InstaX Bot Logo" className="h-9 w-9" />
                <h1 className="text-xl font-bold text-gray-900 tracking-tight">InstaX bot</h1>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="hover:bg-orange-100 hover:text-[#E86C15] rounded-full h-10 w-10"
                onClick={onToggle}
              >
                <X className="h-6 w-6" />
              </Button>
            </div>
            <nav className="flex-1 px-4 py-4 overflow-y-auto bg-white">
              <div className="space-y-1">{renderNavItems(getNavItems())}</div>
            </nav>
            <div className="px-4 py-4 border-t border-gray-100 flex-shrink-0 bg-gray-50/50 mb-0">
              {renderNavItems(bottomNavItems)}
            </div>
          </div>
        </div>
      )}
    </>
  );

  // ── Desktop Sidebar ───────────────────────────────────────────────────────
  const RegularSidebar = () => (
    <aside
      ref={sidebarRef}
      className={`
        ${isOpen ? "w-60" : "w-[68px]"}
        flex flex-col bg-white h-screen
        transition-all duration-300 ease-in-out
        hidden md:flex shadow-xl border-r border-gray-100
        sticky top-0 z-30 overflow-hidden rounded-r-[20px]
      `}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className={`flex items-center h-14 flex-shrink-0 border-b border-gray-100 ${isOpen ? "px-4 justify-between" : "justify-center"}`}>
        <div className="flex items-center gap-2 min-w-0">
          <img src={instaxbotLogo} alt="InstaX Bot Logo" className="h-8 w-8 flex-shrink-0" />
          {isOpen && <h1 className="text-lg font-bold text-gray-900 truncate tracking-tight">InstaX bot</h1>}
        </div>
        {isOpen && (
          <Button
            variant="ghost"
            size="icon"
            className="text-gray-500 hover:bg-orange-100 hover:text-[#D63031] flex-shrink-0 rounded-xl h-8 w-8"
            onClick={() => setIsHovering(false)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <nav
          ref={scrollRef}
          className={`flex-1 py-3 overflow-y-auto overflow-x-hidden ${isOpen ? "px-3" : "px-2"}`}
          onScroll={handleScroll}
        >
          {renderNavItems(getNavItems())}
        </nav>
        <div className={`py-3 border-t border-gray-100 flex-shrink-0 ${isOpen ? "px-3" : "px-2"}`}>
          {renderNavItems(bottomNavItems)}
        </div>
      </div>
    </aside>
  );

  // ── Return ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Mobile Bottom Nav ── */}
      {isMobile && (
        <motion.div
          initial="visible"
          variants={{
            visible: { y: 0, opacity: 1, scale: 1 },
            hidden: { y: 120, opacity: 0, scale: 0.98 },
          }}
          animate={hidden ? "hidden" : "visible"}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className={`fixed bottom-0 left-0 right-0 z-[10000] md:hidden ${hidden ? "pointer-events-none" : ""}`}
          style={{ height: 88, paddingBottom: 12, paddingLeft: 12, paddingRight: 12 }}
        >
          <nav
            className="relative h-[64px] mx-auto max-w-[420px] flex items-center rounded-[36px] bg-white/95 px-2 shadow-[0_12px_40px_rgba(0,0,0,0.15)] border border-white/20 backdrop-blur-md"
            style={{ marginTop: 8 }}
          >
            {activeIndex !== -1 && activeIndex !== 2 && (
              <motion.div
                layoutId="activePillIndicator"
                className="absolute h-[50px] rounded-[28px] bg-orange-600 shadow-[0_8px_20px_rgba(232,108,21,0.3)]"
                initial={false}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
                style={{
                  width: `calc((100% - 16px) / 5)`,
                  left: `calc(8px + (${activeIndex} * (100% - 16px) / 5))`,
                }}
              />
            )}

            {mobileNavItems.map((item, idx) => {
              const isActive = activeIndex === idx;
              const isChat = item.name === "Chat";
              const isLocked = Boolean(item.locked);

              if (isChat) {
                return (
                  <button
                    key={item.name}
                    onClick={() => {
                      if (isLocked) return;
                      navigate(item.path);
                    }}
                    className={`relative z-20 flex flex-1 flex-col items-center outline-none ${isLocked ? "opacity-50 cursor-not-allowed" : ""}`}
                    style={{ marginTop: -36 }}
                  >
                    <div
                      className={`
                        relative flex items-center justify-center
                        w-[60px] h-[60px] rounded-full
                        transition-all duration-300
                        ${isActive
                          ? "shadow-[0_0_0_3px_rgba(234,88,12,0.18),0_8px_20px_rgba(234,88,12,0.18)]"
                          : "shadow-[0_4px_20px_rgba(0,0,0,0.18)]"
                        }
                      `}
                    >
                      <div
                        className={`
                          flex items-center justify-center
                          w-[60px] h-[60px] rounded-full bg-white
                          border-[3px] transition-all duration-300
                          ${isActive ? "border-orange-500" : "border-gray-100"}
                        `}
                      >
                        <div
                          className={`flex items-center justify-center w-[50px] h-[50px] rounded-full transition-all duration-300 ${isActive ? "border-2 border-orange-400 bg-white" : "bg-white"
                            }`}
                        >
                          <img src={chatLogo} alt="Chat" className="w-7 h-7 object-contain" />
                        </div>
                      </div>
                    </div>

                    <span
                      className={`
                        text-[10px] font-bold uppercase tracking-tight mt-1 leading-none
                        transition-colors duration-200
                        ${isActive ? "text-orange-600" : "text-slate-500"}
                      `}
                    >
                      {item.name}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.name}
                  onClick={() => {
                    if (isLocked) return;
                    navigate(item.path);
                  }}
                  className={`relative z-10 flex flex-1 flex-col items-center justify-center gap-1 outline-none ${isLocked ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <motion.div
                    animate={{ scale: isActive && !isLocked ? 1.15 : 1, y: isActive && !isLocked ? -1 : 0 }}
                    className={isLocked ? "text-slate-300" : isActive ? "text-white" : "text-slate-400"}
                  >
                    <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                  </motion.div>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-tight transition-colors duration-200 ${isLocked ? "text-slate-300" : isActive ? "text-white" : "text-slate-500"
                      }`}
                  >
                    {item.name}
                  </span>
                  {isLocked && (
                    <Lock className="absolute right-3 top-2 h-3.5 w-3.5 text-[#fb923c]" />
                  )}
                </button>
              );
            })}
          </nav>
        </motion.div>
      )}

      {isMobile && <MobileDrawer />}
      {!isMobile && <RegularSidebar />}
    </>
  );
}

