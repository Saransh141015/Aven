import React, { useEffect, useMemo, useState } from 'react';

interface AtmosphereScreenProps {
  homeCity: string;
  isSignedIn: boolean;
  onOpenProfile: () => void;
  onTriggerToast: (msg: string) => void;
  onOpenChatWithPrompt: (prompt: string) => void;
}

interface DailyForecastItem {
  date: string;
  dayLabel: string;
  conditionLabel: string;
  iconName: string;
  highF: number;
  lowF: number;
  precipProb: number;
  windMaxMph: number;
  detailNote: string;
}

interface WeatherData {
  ok: boolean;
  requestedCity: string;
  locationLabel: string;
  coordinatesLabel: string;
  localTimeLabel: string;
  sunriseLabel: string;
  sunsetLabel: string;
  current: {
    temperatureF: number;
    feelsLikeF: number;
    conditionLabel: string;
    badgeLabel: string;
    iconName: string;
    summary: string;
    humidity: number;
    dewPointF: number;
    cloudCoverPct: number;
    cloudSummary: string;
    windMph: number;
    windDirShort: string;
    windSummary: string;
    uvIndex: number;
    uvSummary: string;
    visibilityMiles: string;
    pressureHpa: number;
    pressureTrend: string;
  };
  pressureSeries: number[];
  pressureTimeLabels: string[];
  daily: DailyForecastItem[];
}

function buildPressurePaths(values: number[]) {
  const series = values.length >= 2 ? values : [1014, 1014.5, 1014.8, 1015];
  const minVal = Math.min(...series);
  const maxVal = Math.max(...series);
  const span = Math.max(maxVal - minVal, 1.5);

  const width = 320;
  const height = 60;
  const padTop = 10;
  const padBottom = 12;
  const usableHeight = height - padTop - padBottom;

  const coords = series.map((val, idx) => {
    const x = (idx / (series.length - 1)) * width;
    const normalized = (val - minVal) / span;
    const y = height - padBottom - normalized * usableHeight;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  let linePath = `M${coords[0].x},${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = Number(((prev.x + curr.x) / 2).toFixed(1));
    linePath += ` C${midX},${prev.y} ${midX},${curr.y} ${curr.x},${curr.y}`;
  }

  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
  const lastPoint = coords[coords.length - 1];

  return { linePath, areaPath, lastPoint };
}

export const AtmosphereScreen: React.FC<AtmosphereScreenProps> = ({
  homeCity,
  isSignedIn,
  onOpenProfile,
  onTriggerToast,
  onOpenChatWithPrompt,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [dynamicText, setDynamicText] = useState('');
  const [isAcousticListening, setIsAcousticListening] = useState(false);
  const [selectedDayDetails, setSelectedDayDetails] = useState<string | null>(null);

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [isLoadingWeather, setIsLoadingWeather] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const effectiveCity = homeCity.trim() || 'Malibu, CA';

  useEffect(() => {
    const controller = new AbortController();
    let isCancelled = false;

    const loadWeather = async () => {
      setIsLoadingWeather(true);
      setWeatherError(null);
      setDynamicText('');

      try {
        const res = await fetch(`/api/weather?city=${encodeURIComponent(effectiveCity)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (isCancelled) return;

        if (!res.ok || !data.ok) {
          setWeatherError(
            data?.error || `Could not load weather for "${effectiveCity}".`
          );
          setWeather(null);
        } else {
          setWeather(data as WeatherData);
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError' || isCancelled) return;
        setWeatherError(`Unable to fetch local weather for "${effectiveCity}".`);
      } finally {
        if (!isCancelled) {
          setIsLoadingWeather(false);
        }
      }
    };

    loadWeather();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [effectiveCity]);

  const displayCity = weather?.locationLabel || effectiveCity;

  const pressureSvg = useMemo(
    () => buildPressurePaths(weather?.pressureSeries || []),
    [weather?.pressureSeries]
  );

  const buildLiveWeatherContext = () => {
    if (!weather) return `Home city: ${effectiveCity}.`;
    const c = weather.current;
    return `${weather.locationLabel}: ${c.temperatureF}°F (feels like ${c.feelsLikeF}°F), ${c.conditionLabel}, humidity ${c.humidity}%, dew point ${c.dewPointF}°F, wind ${c.windMph} mph ${c.windDirShort}, cloud cover ${c.cloudCoverPct}%, UV ${c.uvIndex}, pressure ${c.pressureHpa} hPa (${c.pressureTrend}), visibility ${c.visibilityMiles}.`;
  };

  const handleExecuteQuery = async (queryOverride?: string) => {
    const q = (queryOverride || promptInput).trim();
    if (!q) return;

    setIsSynthesizing(true);
    onTriggerToast(`Checking weather in ${displayCity}...`);

    try {
      const res = await fetch('/api/gemini/synth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          domain: 'atmosphere',
          model: 'gemini-3.1-flash-lite',
          city: displayCity,
          weatherContext: buildLiveWeatherContext(),
        }),
      });
      const data = await res.json();
      if (data.text) {
        setDynamicText(data.text);
      }
    } catch {
      if (weather) {
        setDynamicText(
          `"In ${weather.locationLabel}, it is currently ${weather.current.temperatureF}°F with ${weather.current.conditionLabel.toLowerCase()}, ${weather.current.windMph} mph ${weather.current.windDirShort} winds, and ${weather.current.humidity}% humidity."`
        );
      } else {
        setDynamicText(`"Checking local weather conditions for ${displayCity}."`);
      }
    } finally {
      setIsSynthesizing(false);
    }
  };

  const toggleVoiceAcoustic = () => {
    const next = !isAcousticListening;
    setIsAcousticListening(next);
    if (next) {
      onTriggerToast('Acoustic channel active. Listening for your question...');
      setTimeout(() => {
        setIsAcousticListening(false);
      }, 2000);
    }
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto px-3 sm:px-6 space-y-5 pt-4 pb-12">
      {/* Location Header synced to Google Account Home City */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-surface px-3 py-1.5 rounded-full border border-outline-variant">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="font-body-sm text-xs text-black font-medium">
              {displayCity}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface hover:bg-surface-container border border-outline-variant text-[11px] font-medium text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[14px]">
              {isSignedIn ? 'edit_location_alt' : 'account_circle'}
            </span>
            <span>{isSignedIn ? 'Change City' : 'Sign in for Home City'}</span>
          </button>
        </div>

        <div className="font-body-sm text-xs text-black/65 flex items-center gap-2">
          {weather?.localTimeLabel && (
            <span className="text-black/55">{weather.localTimeLabel}</span>
          )}
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[15px] text-primary">location_on</span>
            <span>{weather?.coordinatesLabel || 'Locating...'}</span>
          </span>
        </div>
      </div>

      {weatherError && (
        <div className="rounded-2xl bg-surface border border-error/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-error text-[20px] shrink-0 mt-0.5">
              error_outline
            </span>
            <div>
              <p className="font-body-sm text-sm font-medium text-black">
                Unable to match &ldquo;{effectiveCity}&rdquo;
              </p>
              <p className="font-body-sm text-xs text-black/65 mt-0.5">{weatherError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenProfile}
            className="px-3.5 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            Update Home City
          </button>
        </div>
      )}

      {/* Primary Weather Overview Card */}
      <div className="rounded-2xl bg-surface p-5 sm:p-6 border border-outline-variant space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="font-body-sm text-xs text-primary font-medium">
              Local Weather · {isSignedIn ? 'Google Home City' : 'Default City'}
            </span>
            {isLoadingWeather && !weather ? (
              <div className="mt-2 space-y-2">
                <div className="h-10 w-44 rounded-lg bg-surface-container animate-pulse" />
              </div>
            ) : (
              <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
                <span className="font-display-hero-mobile text-4xl sm:text-5xl text-black tracking-tight">
                  {weather ? `${weather.current.temperatureF}°F` : '--°F'}
                </span>
                <span className="font-headline-md text-xl text-primary font-normal flex items-center gap-1.5">
                  {weather && (
                    <span className="material-symbols-outlined text-[22px]">
                      {weather.current.iconName}
                    </span>
                  )}
                  <span>{weather?.current.conditionLabel || 'Unavailable'}</span>
                </span>
              </div>
            )}
          </div>
          <span className="px-3 py-1 rounded-full bg-primary-container/70 text-primary text-xs font-medium shrink-0">
            {isLoadingWeather && !weather
              ? 'Updating...'
              : weather?.current.badgeLabel || 'Offline'}
          </span>
        </div>

        <p className="font-body-md text-sm sm:text-base text-black/75 leading-relaxed">
          {isLoadingWeather && !weather
            ? `Fetching live local forecast for ${effectiveCity}...`
            : weather?.current.summary ||
              'Update your Google account Home City to view live local weather.'}
        </p>

        {/* Daylight & Atmosphere Details Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="rounded-xl bg-surface-container-low border border-outline-variant px-3 py-2.5">
            <div className="font-body-sm text-[11px] text-black/55">Feels Like</div>
            <div className="font-body-sm text-sm font-semibold text-black mt-0.5">
              {weather ? `${weather.current.feelsLikeF}°F` : '--'}
            </div>
          </div>
          <div className="rounded-xl bg-surface-container-low border border-outline-variant px-3 py-2.5">
            <div className="font-body-sm text-[11px] text-black/55">Visibility</div>
            <div className="font-body-sm text-sm font-semibold text-black mt-0.5">
              {weather ? weather.current.visibilityMiles : '--'}
            </div>
          </div>
          <div className="rounded-xl bg-surface-container-low border border-outline-variant px-3 py-2.5">
            <div className="font-body-sm text-[11px] text-black/55">Sunrise</div>
            <div className="font-body-sm text-sm font-semibold text-black mt-0.5">
              {weather?.sunriseLabel || '--'}
            </div>
          </div>
          <div className="rounded-xl bg-surface-container-low border border-outline-variant px-3 py-2.5">
            <div className="font-body-sm text-[11px] text-black/55">Sunset</div>
            <div className="font-body-sm text-sm font-semibold text-black mt-0.5">
              {weather?.sunsetLabel || '--'}
            </div>
          </div>
        </div>
      </div>

      {/* Calm Ask Aven Weather Module */}
      <div className="rounded-2xl bg-surface p-4 sm:p-5 space-y-3 border border-outline-variant">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary-container flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-[17px]">
                {weather?.current.iconName || 'wb_sunny'}
              </span>
            </div>
            <div>
              <span className="font-headline-sm text-sm sm:text-base text-black font-semibold">
                Ask Aven
              </span>
              <p className="font-body-sm text-xs text-black/60">
                Ask about today&apos;s weather, breeze, or outdoor plans in {displayCity}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center rounded-xl bg-surface-container-low p-1.5 border border-outline-variant focus-within:border-primary">
          <span className="material-symbols-outlined text-black/50 ml-2 text-[19px]">search</span>
          <input
            className="w-full bg-transparent px-2.5 text-black placeholder:text-black/45 text-sm font-body-sm focus:outline-none min-w-0"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleExecuteQuery();
            }}
            placeholder={`Ask about rain, wind, or clothing for ${displayCity}...`}
            type="text"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleVoiceAcoustic}
              title="Voice input"
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                isAcousticListening
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface text-black/70 hover:text-primary border border-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">mic</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenChatWithPrompt(
                  promptInput.trim() || `What is the local weather forecast for ${displayCity}?`
                )
              }
              title="Open in Chat"
              className="w-9 h-9 rounded-lg flex items-center justify-center bg-surface text-black/70 hover:text-primary border border-outline-variant"
            >
              <span className="material-symbols-outlined text-[18px]">chat_bubble_outline</span>
            </button>
            <button
              type="button"
              onClick={() => handleExecuteQuery()}
              disabled={isSynthesizing || !promptInput.trim()}
              className="h-9 px-3.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1 disabled:opacity-45"
            >
              <span>{isSynthesizing ? '...' : 'Ask'}</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>

        {dynamicText && (
          <div className="p-3.5 rounded-xl bg-surface-container-low space-y-1.5 border border-outline-variant">
            <div className="flex items-center justify-between">
              <span className="font-body-sm text-xs text-primary font-semibold">
                Aven Weather Note
              </span>
              <button
                type="button"
                onClick={() => setDynamicText('')}
                className="text-black/50 hover:text-black"
                aria-label="Close response"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
            <p className="font-headline-md text-base sm:text-lg text-black italic leading-relaxed">
              {dynamicText}
            </p>
          </div>
        )}
      </div>

      {/* Calm Barometric Pressure Trend */}
      <div className="rounded-2xl bg-surface p-4 sm:p-5 space-y-3 border border-outline-variant">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-body-sm text-xs text-black/60">Hourly Trend</span>
            <h2 className="font-headline-md text-xl text-black font-normal">
              Barometric Pressure
            </h2>
          </div>
          <span className="font-body-sm text-xs text-primary font-semibold bg-primary-container/60 px-2.5 py-1 rounded-full">
            {weather
              ? `${weather.current.pressureHpa} hPa · ${weather.current.pressureTrend}`
              : '-- hPa'}
          </span>
        </div>

        <div className="w-full h-24 rounded-xl bg-surface-container-low p-3 flex items-end border border-outline-variant">
          <svg className="w-full h-full overflow-visible" fill="none" viewBox="0 0 320 60">
            <defs>
              <linearGradient id="baro-grad-calm" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#244f46" stopOpacity="0.2"></stop>
                <stop offset="100%" stopColor="#244f46" stopOpacity="0.0"></stop>
              </linearGradient>
            </defs>
            <path d={pressureSvg.areaPath} fill="url(#baro-grad-calm)"></path>
            <path
              d={pressureSvg.linePath}
              stroke="#244f46"
              strokeLinecap="round"
              strokeWidth="2"
            ></path>
            <circle
              cx={pressureSvg.lastPoint.x}
              cy={pressureSvg.lastPoint.y}
              fill="#244f46"
              stroke="#ffffff"
              strokeWidth="1.5"
              r="3.5"
            ></circle>
          </svg>
        </div>

        <div className="flex justify-between font-body-sm text-xs text-black/60 px-1">
          {(weather?.pressureTimeLabels || ['Earlier', 'Midday', 'Evening', 'Now']).map(
            (label, idx) => (
              <span key={`${label}-${idx}`}>{label}</span>
            )
          )}
        </div>
      </div>

      {/* 2x2 Calm Weather Conditions Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-surface flex flex-col justify-between border border-outline-variant">
          <div className="flex items-center justify-between text-black/65">
            <span className="font-body-sm text-xs font-medium">Humidity</span>
            <span className="material-symbols-outlined text-[18px] text-primary">
              water_drop
            </span>
          </div>
          <div className="my-2">
            <div className="font-headline-sm text-xl text-black font-semibold">
              {weather ? `${weather.current.humidity}%` : '--%'}
            </div>
            <div className="font-body-sm text-xs text-black/65">
              {weather ? `Dew point ${weather.current.dewPointF}°F` : 'Dew point --'}
            </div>
          </div>
          <div className="w-full bg-surface-container rounded-full h-1.5">
            <div
              className="bg-primary h-1.5 rounded-full transition-all"
              style={{ width: `${weather?.current.humidity ?? 0}%` }}
            ></div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface flex flex-col justify-between border border-outline-variant">
          <div className="flex items-center justify-between text-black/65">
            <span className="font-body-sm text-xs font-medium">Cloud Cover</span>
            <span className="material-symbols-outlined text-[18px] text-secondary">cloud</span>
          </div>
          <div className="my-2">
            <div className="font-headline-sm text-xl text-black font-semibold">
              {weather ? `${weather.current.cloudCoverPct}%` : '--%'}
            </div>
            <div className="font-body-sm text-xs text-secondary">
              {weather?.current.cloudSummary || '--'}
            </div>
          </div>
          <div className="w-full bg-surface-container rounded-full h-1.5">
            <div
              className="bg-secondary/70 h-1.5 rounded-full transition-all"
              style={{ width: `${weather?.current.cloudCoverPct ?? 0}%` }}
            ></div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface flex flex-col justify-between border border-outline-variant">
          <div className="flex items-center justify-between text-black/65">
            <span className="font-body-sm text-xs font-medium">Wind</span>
            <span className="material-symbols-outlined text-[18px] text-primary">air</span>
          </div>
          <div className="my-2">
            <div className="font-headline-sm text-xl text-black font-semibold">
              {weather ? `${weather.current.windMph} mph` : '-- mph'}
            </div>
            <div className="font-body-sm text-xs text-black/65">
              {weather?.current.windSummary || '--'}
            </div>
          </div>
          <div className="font-body-sm text-xs text-primary font-medium">
            {weather ? `Direction ${weather.current.windDirShort}` : 'Wind direction --'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface flex flex-col justify-between border border-outline-variant">
          <div className="flex items-center justify-between text-black/65">
            <span className="font-body-sm text-xs font-medium">UV Index</span>
            <span className="material-symbols-outlined text-[18px] text-secondary">wb_sunny</span>
          </div>
          <div className="my-2">
            <div className="font-headline-sm text-xl text-black font-semibold">
              {weather ? weather.current.uvIndex : '--'}
            </div>
            <div className="font-body-sm text-xs text-black/65">
              {weather ? `Visibility ${weather.current.visibilityMiles}` : 'Visibility --'}
            </div>
          </div>
          <div className="font-body-sm text-xs text-black/70">
            {weather?.current.uvSummary || '--'}
          </div>
        </div>
      </div>

      {/* 5-Day Forecast */}
      <div className="rounded-2xl bg-surface p-4 sm:p-5 space-y-3 border border-outline-variant">
        <div className="flex items-center justify-between">
          <span className="font-headline-md text-xl text-black font-normal">
            5-Day Forecast
          </span>
          <span className="font-body-sm text-xs text-black/60">
            Tap any day for notes
          </span>
        </div>

        <div className="space-y-2">
          {(weather?.daily || []).length === 0 ? (
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-xs text-black/60">
              {isLoadingWeather ? 'Loading 5-day forecast...' : 'Forecast unavailable.'}
            </div>
          ) : (
            weather!.daily.map((day, idx) => (
              <div
                key={day.date}
                onClick={() => setSelectedDayDetails(day.detailNote)}
                className="flex items-center justify-between p-3 rounded-xl bg-surface-container-low border border-outline-variant cursor-pointer hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-body-sm text-xs w-12 shrink-0 ${
                      idx === 0 ? 'text-primary font-semibold' : 'text-black/65 font-medium'
                    }`}
                  >
                    {day.dayLabel}
                  </span>
                  <span className="material-symbols-outlined text-primary text-[20px] shrink-0">
                    {day.iconName}
                  </span>
                  <span className="font-body-md text-sm text-black truncate">
                    {day.conditionLabel}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {day.precipProb >= 15 && (
                    <span className="text-[11px] font-medium text-primary bg-primary-container/60 px-2 py-0.5 rounded-full">
                      {day.precipProb}% rain
                    </span>
                  )}
                  <div className="font-body-sm text-xs text-black">
                    <span className="font-semibold">{day.highF}°</span>
                    <span className="text-black/40 mx-1">/</span>
                    <span className="text-black/65">{day.lowF}°</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Selected Day Forecast Modal */}
      {selectedDayDetails && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in"
          onClick={() => setSelectedDayDetails(null)}
        >
          <div
            className="w-full max-w-md bg-surface border border-outline-variant rounded-2xl p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant">
              <h3 className="font-headline-sm text-base text-black font-semibold">
                Daily Outlook
              </h3>
              <button
                onClick={() => setSelectedDayDetails(null)}
                className="text-black/55 hover:text-black p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <p className="font-body-md text-sm text-black leading-relaxed bg-surface-container-low p-3.5 rounded-xl border border-outline-variant">
              {selectedDayDetails}
            </p>
            <button
              onClick={() => setSelectedDayDetails(null)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
