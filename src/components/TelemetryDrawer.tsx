import React from 'react';

interface TelemetryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  homeCity: string;
}

export const TelemetryDrawer: React.FC<TelemetryDrawerProps> = ({
  isOpen,
  onClose,
  homeCity,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-surface border-l border-outline-variant p-5 sm:p-6 overflow-y-auto shadow-xl flex flex-col justify-between"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-outline-variant">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary-container flex items-center justify-center text-primary">
                <span className="material-symbols-outlined text-[20px]">tune</span>
              </div>
              <div>
                <h3 className="font-headline-md text-xl text-black font-normal leading-tight">
                  Workspace Overview
                </h3>
                <span className="font-body-sm text-xs text-black/65">
                  Active tools &amp; quiet studio status
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close Overview"
              className="p-1.5 rounded-lg text-black/60 hover:text-black hover:bg-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Calm Highlights */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
              <span className="font-body-sm text-xs text-black/65">Local Weather</span>
              <div className="font-headline-sm text-lg text-black font-semibold mt-0.5 truncate">
                Live Sync
              </div>
              <span className="font-body-sm text-xs text-primary truncate block">
                {homeCity || 'Malibu, CA'}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
              <span className="font-body-sm text-xs text-black/65">Image Studio</span>
              <div className="font-headline-sm text-lg text-black font-semibold mt-0.5">
                Ready
              </div>
              <span className="font-body-sm text-xs text-secondary">Minimalist Palette</span>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
              <span className="font-body-sm text-xs text-black/65">Travel Planner</span>
              <div className="font-headline-sm text-lg text-black font-semibold mt-0.5">
                Live Maps
              </div>
              <span className="font-body-sm text-xs text-primary">Places &amp; Routes</span>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
              <span className="font-body-sm text-xs text-black/65">Assistant</span>
              <div className="font-headline-sm text-lg text-black font-semibold mt-0.5">
                Available
              </div>
              <span className="font-body-sm text-xs text-black/70">Text &amp; Voice</span>
            </div>
          </div>

          {/* Workspace Sections List */}
          <div className="rounded-xl bg-surface-container-low p-4 space-y-2.5 border border-outline-variant">
            <div className="flex items-center justify-between pb-1">
              <span className="font-body-sm text-xs font-semibold text-black">
                Connected Sections
              </span>
              <span className="font-body-sm text-xs text-primary font-medium">All Ready</span>
            </div>

            <div className="flex items-center justify-between text-xs py-2 border-b border-outline-variant">
              <span className="text-black">Images &amp; Visual Studio</span>
              <span className="text-primary font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Ready
              </span>
            </div>
            <div className="flex items-center justify-between text-xs py-2 border-b border-outline-variant">
              <span className="text-black">Research Library &amp; Notes</span>
              <span className="text-primary font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Ready
              </span>
            </div>
            <div className="flex items-center justify-between text-xs py-2 border-b border-outline-variant">
              <span className="text-black">Weather &amp; Local Outlook</span>
              <span className="text-secondary font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" /> Live
              </span>
            </div>
            <div className="flex items-center justify-between text-xs py-2 border-b border-outline-variant">
              <span className="text-black">Travel &amp; Google Maps</span>
              <span className="text-primary font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Connected
              </span>
            </div>
            <div className="flex items-center justify-between text-xs py-1.5">
              <span className="text-black">Aven Assistant</span>
              <span className="text-primary font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Online
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-surface-container-low p-4 border border-outline-variant">
            <p className="font-body-sm text-xs text-black/75 leading-relaxed">
              Your workspace is set to a calm, distraction-free theme. Switch sections anytime using the bar below or open Chat to ask a question.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-5 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-black font-body-sm text-xs font-semibold transition-colors border border-outline-variant"
        >
          Close
        </button>
      </div>
    </div>
  );
};
