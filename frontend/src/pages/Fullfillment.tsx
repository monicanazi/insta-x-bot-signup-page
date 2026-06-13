import React, { useState, useEffect } from 'react';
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
  Icon: React.ElementType;
}

const TABS: Tab[] = [
  { id: 'order',    label: 'Order',   Icon: ClipboardList },
  { id: 'printing', label: 'Print',   Icon: Printer       },
  { id: 'packing',  label: 'Pack',    Icon: Package       },
  { id: 'tracking', label: 'Track',   Icon: MapPin        },
  { id: 'holding',  label: 'Hold',    Icon: PauseCircle   },
];

const Fulfillment: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>('order');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      let tag = document.getElementById('store-tab-styles-fulfillment') as HTMLStyleElement;
      if (!tag) {
        tag = document.createElement('style');
        tag.id = 'store-tab-styles-fulfillment';
        document.head.appendChild(tag);
      }
      tag.textContent = `
        .store-tab-nav {
          background: #ffffff;
          border-bottom: 1px solid #f0f0f0;
          position: sticky;
          top: 0;
          z-index: 40;
          width: 100%;
        }
        .store-tab-nav__inner {
          display: flex;
          width: 100%;
          max-width: 960px;
          margin: 0 auto;
        }
        .store-tab-btn {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 10px 6px 8px;
          height: 64px;
          border: none;
          border-bottom: 2px solid transparent;
          background: transparent;
          cursor: pointer;
          font-family: inherit;
          color: #9ca3af;
          white-space: nowrap;
          transition: color 0.15s ease, border-color 0.15s ease, background 0.15s ease;
        }
        .store-tab-btn:hover {
          color: #E8470A;
          background: rgba(232,71,10,0.04);
        }
        .store-tab-btn.active {
          color: #E8470A;
          border-bottom: 2px solid #E8470A;
          background: rgba(232,71,10,0.04);
        }
        .store-tab-btn__icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .store-tab-btn__label {
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.3px;
          line-height: 1;
          color: inherit;
        }
        @media (max-width: 640px) {
          .store-tab-btn {
            height: 58px;
            gap: 3px;
            padding: 8px 4px 6px;
          }
          .store-tab-btn__label { font-size: 10px; }
        }
        @media (max-width: 380px) {
          .store-tab-btn__label { font-size: 9px; }
        }
      `;
    }
  }, []);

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
    <div className="flex flex-col min-h-dvh bg-slate-50">

      {/* ── Page Header & Tab Bar (Identical to Store UI) ── */}
      <div className="store-tab-nav">
        <div className="store-tab-nav__inner">
          {TABS.map(({ id, label, Icon }) => {
            const active = currentView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setCurrentView(id)}
                className={`store-tab-btn ${active ? 'active' : ''}`}
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <span className="store-tab-btn__icon">
                  <Icon size={16} color={active ? '#E8470A' : '#9ca3af'} />
                </span>
                <span className="store-tab-btn__label">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Page Content ── */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden bg-slate-50/50 pt-4 pb-28 sm:py-6">
        <div className="w-full px-3 sm:px-6">
          {renderStation()}
        </div>
      </div>

    </div>
  );
};

export default Fulfillment;