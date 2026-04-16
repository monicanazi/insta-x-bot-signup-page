import React, { useState } from 'react';
import Order from './Order';
import Printing from './Printing';
import Packing from './Packing';
import Tracking from './Tracking';
import Holding from './Holding';
import { ClipboardList, Printer, Package, MapPin, PauseCircle } from 'lucide-react';

type View = 'order' | 'printing' | 'packing' | 'tracking' | 'holding';

interface Tab {
  id: View;
  label: string;
  icon: React.ReactNode;
}

const TABS: Tab[] = [
  { id: 'order',    label: 'Order',   icon: <ClipboardList size={18} /> },
  { id: 'printing', label: 'Print',   icon: <Printer       size={18} /> },
  { id: 'packing',  label: 'Pack',    icon: <Package       size={18} /> },
  { id: 'tracking', label: 'Track',   icon: <MapPin        size={18} /> },
  { id: 'holding',  label: 'Hold',    icon: <PauseCircle   size={18} /> },
];

const Fulfillment: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>('order');

  const renderStation = () => {
    switch (currentView) {
      case 'order':    return <Order />;
      case 'printing': return <Printing />;
      case 'packing':  return <Packing />;
      case 'tracking': return <Tracking />;
      case 'holding':  return <Holding />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">

      {/* ── Top Tab Bar ── */}
      <div className="mx-3 mt-3 bg-white border border-gray-200 rounded-[20px] shadow-[0_10px_30px_rgba(15,23,42,0.06)] sticky top-3 z-10 overflow-hidden">
        <div className="flex w-full">
          {TABS.map((tab) => {
            const isActive = currentView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCurrentView(tab.id)}
                className={`ui-module-tab ${isActive ? 'ui-module-tab-active' : ''}`}
              >
                {/* Icon with gradient when active */}
                <span style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: isActive ? 'transparent' : 'inherit',
                  ...(isActive ? {
                    background: 'linear-gradient(to right, #F57F26, #D63031)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  } : {}),
                }}>
                  {/* Re-render icon with explicit color for non-SVG-text approach */}
                  {React.cloneElement(tab.icon as React.ReactElement, {
                    color: isActive ? '#F57F26' : '#9ca3af',
                    size: 18,
                  })}
                </span>
                <span style={{
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: 0.3,
                  background: isActive ? 'linear-gradient(to right, #F57F26, #D63031)' : 'none',
                  WebkitBackgroundClip: isActive ? 'text' : 'unset',
                  WebkitTextFillColor: isActive ? 'transparent' : 'inherit',
                  color: isActive ? 'transparent' : '#9ca3af',
                }}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Station Content ── */}
      <div className="flex-1 overflow-auto">
        {renderStation()}
      </div>

    </div>
  );
};

export default Fulfillment;

