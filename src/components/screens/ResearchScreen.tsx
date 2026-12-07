import React, { useCallback, useState } from 'react';
import chamberCoreImg from '../../assets/images/jarvis_holographic_core_1793089042004.jpg';

interface ResearchScreenProps {
  onTriggerToast: (msg: string) => void;
  onOpenChatWithPrompt: (prompt: string) => void;
}

interface SearchSourceItem {
  title: string;
  uri: string;
  domain: string;
}

interface CitationModalData {
  id: string;
  title: string;
  source: string;
  impact: string;
  abstract: string;
}

const DEFAULT_RESEARCH_TOPIC = 'Clean fusion energy recent milestones and breakthroughs';

export const ResearchScreen: React.FC<ResearchScreenProps> = ({
  onTriggerToast,
  onOpenChatWithPrompt,
}) => {
  const [researchInput, setResearchInput] = useState('');
  const [activeTopic, setActiveTopic] = useState<string>('Research & Live Search');
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [summaryText, setSummaryText] = useState('');
  const [searchSources, setSearchSources] = useState<SearchSourceItem[]>([]);
  const [searchQueries, setSearchQueries] = useState<string[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);
  const [isGrounded, setIsGrounded] = useState(false);

  const [activeCitation, setActiveCitation] = useState<CitationModalData | null>(null);

  const runGoogleSearch = useCallback(
    async (queryText: string, displayLabel?: string, showToast = true) => {
      const q = queryText.trim();
      if (!q) return;

      setIsSearching(true);
      setSearchError(null);
      setIsQuotaExceeded(false);
      setActiveTopic(displayLabel || q);

      if (showToast) {
        onTriggerToast('Searching Google for live sources...');
      }

      try {
        const res = await fetch('/api/research/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: q }),
        });

        const data = await res.json();
        if (!res.ok || data?.ok === false) {
          setSummaryText('');
          setSearchSources([]);
          setSearchQueries([]);
          setIsGrounded(false);
          setIsQuotaExceeded(Boolean(data?.quotaExceeded));
          setSearchError(data?.error || 'Could not retrieve Google Search results.');
          return;
        }

        setSummaryText(typeof data.summary === 'string' ? data.summary : '');
        setSearchSources(Array.isArray(data.sources) ? data.sources : []);
        setSearchQueries(Array.isArray(data.searchQueries) ? data.searchQueries : []);
        setIsGrounded(Boolean(data.grounded));
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to fetch live Google Search results right now.';
        setSearchError(msg);
      } finally {
        setIsSearching(false);
      }
    },
    [onTriggerToast]
  );

  const runStandardSummaryFallback = async () => {
    const q = (researchInput || activeTopic).trim();
    if (!q || isSearching) return;
    setIsSearching(true);
    setSearchError(null);
    setIsQuotaExceeded(false);
    try {
      const res = await fetch('/api/gemini/synth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          domain: 'research',
          model: 'gemini-3.1-flash-lite',
        }),
      });
      const data = await res.json();
      if (data?.text) {
        setSummaryText(data.text);
        setIsGrounded(false);
      }
    } catch {
      setSearchError('Unable to reach Aven right now.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmitSearch = () => {
    const q = researchInput.trim();
    if (!q || isSearching) return;
    void runGoogleSearch(q, q, true);
  };

  const toggleVoice = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onTriggerToast('Voice input is not supported in this browser.');
      return;
    }

    if (isVoiceActive) {
      setIsVoiceActive(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';
      recognition.onstart = () => setIsVoiceActive(true);
      recognition.onend = () => setIsVoiceActive(false);
      recognition.onerror = () => setIsVoiceActive(false);
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setResearchInput(transcript);
          void runGoogleSearch(transcript, transcript, true);
        }
      };
      recognition.start();
    } catch {
      setIsVoiceActive(false);
    }
  };

  const handleExportJson = () => {
    const dossierData = {
      topic: activeTopic,
      groundedWithGoogleSearch: isGrounded,
      summary: summaryText,
      searchQueries,
      sources: searchSources,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(dossierData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Aven_Research_Notes.json';
    a.click();
    URL.revokeObjectURL(url);
    onTriggerToast('Research notes exported to JSON.');
  };

  const handleCopySummary = () => {
    const payload = [
      activeTopic,
      summaryText,
      ...searchSources.map((s) => `${s.title}: ${s.uri}`),
    ]
      .filter(Boolean)
      .join('\n\n');
    if (payload) {
      void navigator.clipboard?.writeText(payload);
      onTriggerToast('Research summary & links copied.');
    }
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto px-3 sm:px-6 space-y-5 pt-4 pb-12">
      {/* Editorial Research Overview Card */}
      <div className="rounded-2xl bg-surface p-5 sm:p-6 border border-outline-variant space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-body-sm text-xs text-primary font-medium flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            Research · Google Search Grounded
          </span>
          <span className="font-body-sm text-xs text-black/65">
            Live web sources
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-headline-lg-mobile text-2xl sm:text-3xl text-black font-normal tracking-tight">
            {activeTopic}
          </h1>
          <p className="font-body-md text-sm sm:text-base text-black/75 leading-relaxed">
            Search any subject to read clear summaries grounded in current web sources and verified citations from Google Search.
          </p>
        </div>

        {/* Search & Ask Aven Bar */}
        <div className="flex items-center rounded-xl bg-surface-container-low p-1.5 border border-outline-variant focus-within:border-primary">
          <span className="material-symbols-outlined text-black/50 ml-2 text-[19px]">search</span>
          <input
            className="w-full bg-transparent px-2.5 text-black font-body-sm text-sm placeholder:text-black/45 focus:outline-none min-w-0"
            value={researchInput}
            onChange={(e) => setResearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmitSearch();
            }}
            placeholder="Search any topic, recent study, or scientific question..."
            type="text"
          />
          <div className="flex items-center gap-1">
            <button
              onClick={toggleVoice}
              aria-label="Voice input"
              title="Voice input"
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all ${
                isVoiceActive
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface text-black/70 hover:text-primary border border-outline-variant'
              }`}
              type="button"
            >
              <span className="material-symbols-outlined text-[18px]">mic</span>
            </button>
            <button
              onClick={handleSubmitSearch}
              disabled={isSearching || !researchInput.trim()}
              className="h-9 px-3.5 rounded-lg bg-primary text-on-primary text-xs font-semibold flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all disabled:opacity-45"
              type="button"
            >
              <span>{isSearching ? 'Searching...' : 'Search'}</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Google Search Summary Card (shown while searching, on error, or with results) */}
      {(isSearching || searchError || summaryText) && (
        <div className="rounded-2xl bg-surface p-4 sm:p-5 border border-outline-variant space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary-container flex items-center justify-center text-primary">
                <span className="material-symbols-outlined text-[17px]">travel_explore</span>
              </div>
              <div>
                <span className="font-headline-sm text-sm sm:text-base text-black font-semibold">
                  Aven Research Summary
                </span>
                <p className="font-body-sm text-xs text-black/60">
                  {isGrounded
                    ? 'Grounded in live Google Search results'
                    : 'Research summary'}
                </p>
              </div>
            </div>

            {researchInput.trim() && (
              <button
                type="button"
                onClick={() => void runGoogleSearch(researchInput.trim(), researchInput.trim(), true)}
                disabled={isSearching}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-black text-xs font-medium border border-outline-variant flex items-center gap-1 disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-[14px] ${isSearching ? 'animate-spin' : ''}`}>
                  refresh
                </span>
                <span>Refresh</span>
              </button>
            )}
          </div>

          {isSearching ? (
            <div className="space-y-2.5 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant animate-pulse">
              <div className="h-4 bg-surface-container-high rounded w-3/4" />
              <div className="h-4 bg-surface-container-high rounded w-full" />
              <div className="h-4 bg-surface-container-high rounded w-2/3" />
            </div>
          ) : searchError ? (
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant space-y-2.5">
              <p className="font-body-sm text-sm text-black">{searchError}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void runGoogleSearch(researchInput.trim() || DEFAULT_RESEARCH_TOPIC, activeTopic, true)}
                  className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-medium"
                >
                  Try Again
                </button>
                {isQuotaExceeded && (
                  <button
                    type="button"
                    onClick={() => void runStandardSummaryFallback()}
                    className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-container text-black text-xs font-medium border border-outline-variant"
                  >
                    Summarize Without Web Search
                  </button>
                )}
              </div>
            </div>
          ) : summaryText ? (
            <div className="bg-surface-container-low rounded-xl p-4 border border-outline-variant space-y-3">
              <p className="font-body-md text-sm sm:text-base leading-relaxed text-black">
                {summaryText}
              </p>

              {searchQueries.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="font-body-sm text-[11px] text-black/60 mr-1">
                    Searched:
                  </span>
                  {searchQueries.map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => {
                        setResearchInput(sq);
                        void runGoogleSearch(sq, sq, true);
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-surface border border-outline-variant text-[11px] text-black/75 hover:text-primary hover:border-primary/40 transition-colors"
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/70">
                <button
                  type="button"
                  onClick={() =>
                    onOpenChatWithPrompt(`Explore this research topic further: ${activeTopic}\n\n${summaryText}`)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface text-primary text-xs font-medium border border-outline-variant hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[14px]">chat_bubble_outline</span>
                  <span>Continue in Chat</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface text-black/75 text-xs font-medium border border-outline-variant hover:text-black hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[14px]">content_copy</span>
                  <span>Copy Notes</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Live Google Search Sources */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="font-headline-sm text-base text-black font-semibold">
            Sources from Google Search
          </span>
          <span className="font-body-sm text-xs text-black/60">
            {isSearching
              ? 'Loading...'
              : `${searchSources.length} ${searchSources.length === 1 ? 'source' : 'sources'}`}
          </span>
        </div>

        {isSearching ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 rounded-2xl bg-surface border border-outline-variant animate-pulse"
              />
            ))}
          </div>
        ) : searchSources.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {searchSources.map((src) => (
              <a
                key={src.uri}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl bg-surface p-4 flex flex-col justify-between space-y-2 hover:bg-surface-container-low transition-colors border border-outline-variant group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-primary-container/60 text-primary font-body-sm text-[11px] font-medium truncate max-w-[200px]">
                    {src.domain}
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-black/45 group-hover:text-primary transition-colors">
                    open_in_new
                  </span>
                </div>
                <h3 className="font-body-md text-sm text-black font-semibold leading-snug line-clamp-2">
                  {src.title}
                </h3>
              </a>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface p-4 border border-outline-variant text-xs text-black/65">
            Search any topic above to load live Google Search sources.
          </div>
        )}
      </div>

      {/* Calm Trajectory Chart & Reference Image */}
      <div className="rounded-2xl bg-surface p-4 sm:p-5 space-y-4 border border-outline-variant">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-body-sm text-xs text-black/60">Clean Energy Reference</span>
            <h2 className="font-headline-md text-xl text-black font-normal">
              Net-Gain Energy Horizon
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-primary text-xs font-medium border border-outline-variant">
            2024–2028
          </span>
        </div>

        {/* Calm Sage & Sand SVG Chart */}
        <div className="w-full bg-surface-container-low rounded-xl p-3.5 relative overflow-hidden border border-outline-variant">
          <div className="flex items-center justify-between text-black/60 font-body-sm text-[11px] pb-2">
            <span>2024 Baseline (Q=0.7)</span>
            <span>2026 Expected (Q=2.4)</span>
            <span>2028 Commercial (Q=10+)</span>
          </div>

          <svg
            aria-label="Projected energy gain curve"
            className="w-full h-32 overflow-visible"
            preserveAspectRatio="none"
            viewBox="0 0 320 120"
          >
            <line stroke="#e6e1d6" strokeDasharray="3 3" strokeWidth="1" x1="0" x2="320" y1="30" y2="30" />
            <line stroke="#e6e1d6" strokeDasharray="3 3" strokeWidth="1" x1="0" x2="320" y1="70" y2="70" />
            <line stroke="#e6e1d6" strokeWidth="1" x1="0" x2="320" y1="110" y2="110" />

            <polygon
              fill="#244f46"
              fillOpacity="0.09"
              points="10,105 70,98 140,82 210,50 280,20 310,12 310,40 280,55 210,80 140,96 70,108 10,112"
            />

            <path
              d="M 10 108 Q 90 102, 150 88 T 240 45 T 310 22"
              fill="none"
              stroke="#244f46"
              strokeLinecap="round"
              strokeWidth="2.5"
            />

            <circle cx="10" cy="108" fill="#ffffff" r="3.5" stroke="#244f46" strokeWidth="2" />
            <circle cx="150" cy="88" fill="#ffffff" r="3.5" stroke="#8b603d" strokeWidth="2" />
            <circle cx="240" cy="45" fill="#244f46" r="4" stroke="#ffffff" strokeWidth="1.5" />
            <circle cx="310" cy="22" fill="#8b603d" r="3.5" stroke="#ffffff" strokeWidth="1.5" />

            <text fill="#244f46" fontFamily="Manrope" fontSize="9.5" fontWeight="600" x="178" y="37">
              Target: Net Energy (Q = 10)
            </text>
            <line stroke="#8b603d" strokeDasharray="2 2" strokeWidth="1" x1="240" x2="240" y1="45" y2="110" />
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-2 text-black/70 font-body-sm text-[11px] pt-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary inline-block" /> Expected Path
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-secondary inline-block" /> Key Milestones
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1.5 bg-primary/20 rounded inline-block" /> Confidence Range
            </span>
          </div>
        </div>

        {/* Calm Chamber Photo Card */}
        <div className="relative h-44 w-full rounded-xl overflow-hidden border border-outline-variant">
          <img
            className="w-full h-full object-cover"
            alt="High-field magnetic confinement visualization"
            src={chamberCoreImg}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
            <div>
              <div className="font-body-sm text-[11px] text-secondary font-medium">
                Laboratory Study
              </div>
              <div className="font-body-md text-sm text-black font-semibold">
                High-Field Magnetic Confinement Chamber
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reference Studies & Export */}
      <div className="rounded-2xl bg-surface p-4 sm:p-5 space-y-3 border border-outline-variant">
        <div className="flex items-center justify-between">
          <span className="font-headline-sm text-base text-black font-semibold">
            Reference Background Papers
          </span>
          <span className="font-body-sm text-xs text-black/60">2 key papers</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            onClick={() =>
              setActiveCitation({
                id: 'PSFC-CFS-01',
                title: 'High-field superconducting magnets for compact burning plasma tokamaks',
                source: 'MIT Plasma Science · Sept 2024',
                impact: '92 Citations · Peer Reviewed',
                abstract:
                  'Empirical validation of 20-Tesla superconducting tape assemblies demonstrating stable operation without quenching during rapid test cycles.',
              })
            }
            className="rounded-xl bg-surface-container-low p-3.5 flex flex-col space-y-1.5 hover:bg-surface-container transition-colors border border-outline-variant cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-primary font-medium">MIT Plasma Science</span>
              <span className="text-[11px] text-black/60">Sept 2024</span>
            </div>
            <h3 className="font-body-md text-sm text-black font-semibold leading-snug">
              High-field superconducting magnets for compact tokamaks
            </h3>
            <span className="text-xs text-primary font-medium inline-flex items-center gap-1 pt-1">
              Read summary <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
            </span>
          </div>

          <div
            onClick={() =>
              setActiveCitation({
                id: 'NIF-LLNL-2023',
                title: 'Ignition threshold yields exceeding 3.5 MJ via indirect inertial drive',
                source: 'Lawrence Livermore · Dec 2023',
                impact: 'Reference Study',
                abstract:
                  'Benchmarking energy gain milestones and net-positive experimental energy balance at the National Ignition Facility.',
              })
            }
            className="rounded-xl bg-surface-container-low p-3.5 flex flex-col space-y-1.5 hover:bg-surface-container transition-colors border border-outline-variant cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-secondary font-medium">Lawrence Livermore</span>
              <span className="text-[11px] text-black/60">Dec 2023</span>
            </div>
            <h3 className="font-body-md text-sm text-black font-semibold leading-snug">
              Ignition threshold yields exceeding 3.5 MJ via inertial drive
            </h3>
            <span className="text-xs text-primary font-medium inline-flex items-center gap-1 pt-1">
              Read summary <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
            </span>
          </div>
        </div>

        {/* Export / Share */}
        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={handleExportJson}
            className="flex-1 py-2.5 rounded-xl bg-surface-container-low text-black text-xs flex items-center justify-center gap-1.5 hover:bg-surface-container transition-colors border border-outline-variant font-medium"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            Export Research Notes (.JSON)
          </button>
          <button
            onClick={handleCopySummary}
            className="px-3.5 py-2.5 rounded-xl bg-surface-container-low text-black text-xs flex items-center justify-center hover:bg-surface-container transition-colors border border-outline-variant"
            type="button"
            title="Copy research links"
          >
            <span className="material-symbols-outlined text-[16px]">share</span>
          </button>
        </div>
      </div>

      {/* Citation Detail Modal */}
      {activeCitation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in"
          onClick={() => setActiveCitation(null)}
        >
          <div
            className="w-full max-w-lg bg-surface border border-outline-variant rounded-2xl p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant">
              <div>
                <span className="font-body-sm text-xs text-primary font-medium">{activeCitation.source}</span>
                <h3 className="font-headline-sm text-base text-black font-semibold mt-0.5">
                  {activeCitation.title}
                </h3>
              </div>
              <button
                onClick={() => setActiveCitation(null)}
                className="text-black/55 hover:text-black p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="text-secondary font-medium">{activeCitation.impact}</div>
              <p className="font-body-sm text-sm text-black leading-relaxed bg-surface-container-low p-3.5 rounded-xl border border-outline-variant">
                {activeCitation.abstract}
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  onOpenChatWithPrompt(`Explain this study in simple terms: ${activeCitation.title}`);
                  setActiveCitation(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold"
              >
                Ask in Chat
              </button>
              <button
                onClick={() => setActiveCitation(null)}
                className="px-4 py-2.5 rounded-xl bg-surface-container-low text-black text-xs font-medium border border-outline-variant"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
