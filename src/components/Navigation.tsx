import React from 'react';
import { ScreenTab } from '../types';

interface NavigationProps {
  currentTab: ScreenTab;
  onSelectTab: (tab: ScreenTab) => void;
}

interface NavItem {
  id: ScreenTab;
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'image', label: 'Images', icon: 'palette' },
  { id: 'research', label: 'Research', icon: 'menu_book' },
  { id: 'atmosphere', label: 'Weather', icon: 'wb_sunny' },
  { id: 'voyage', label: 'Travel', icon: 'explore' },
];

export const Navigation: React.FC<NavigationProps> = ({ currentTab, onSelectTab }) => {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pb-safe bg-surface/95 backdrop-blur-md border-t border-outline-variant">
      <div className="flex justify-around items-center h-16 max-w-lg mx-auto px-1">
        {NAV_ITEMS.map((item) => {
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 min-w-[60px] min-h-[46px] transition-all duration-200 relative rounded-xl ${
                isActive
                  ? 'text-primary'
                  : 'text-black/65 hover:text-black hover:bg-surface-container-low'
              }`}
            >
              {isActive && (
                <span className="absolute -top-1 w-6 h-0.5 bg-primary rounded-full" />
              )}
              <span
                className={`material-symbols-outlined text-[20px] transition-transform ${
                  isActive ? 'scale-105' : ''
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`font-body-sm text-[11px] ${
                  isActive ? 'text-primary font-semibold' : 'text-black/70 font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
