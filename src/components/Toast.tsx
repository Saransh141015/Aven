import React from 'react';

interface ToastProps {
  message: string | null;
}

export const Toast: React.FC<ToastProps> = ({ message }) => {
  if (!message) return null;

  return (
    <div className="fixed bottom-20 inset-x-4 z-50 flex items-center justify-center pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-200">
      <div className="flex items-center gap-2 bg-surface text-on-surface px-4 py-2 rounded-full shadow-md font-body-sm text-xs border border-outline-variant max-w-md text-center">
        <span className="material-symbols-outlined text-primary text-[17px]">check_circle</span>
        <span>{message}</span>
      </div>
    </div>
  );
};
