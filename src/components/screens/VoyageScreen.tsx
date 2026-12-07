import React, { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { checkAndDispatchQuotaError } from '../../utils/mapsQuota';
import {
  PlaceAutocompleteField,
  ResolvedPlaceSummary,
  extractPlaceSummary,
} from '../voyage/PlaceAutocompleteField';
import {
  RouteSummaryInfo,
  RouteTravelMode,
  VoyageMapCanvas,
} from '../voyage/VoyageMapCanvas';

interface VoyageScreenProps {
  homeCity: string;
  onTriggerToast: (msg: string) => void;
  onOpenChatWithPrompt: (prompt: string) => void;
}

type PlaceCategoryKey = 'hotels' | 'dining' | 'attractions';

const CATEGORY_CONFIG: Record<
  PlaceCategoryKey,
  { label: string; headingWord: string; queryPrefix: string; includedType?: string; icon: string }
> = {
  hotels: {
    label: 'Hotels',
    headingWord: 'Suggested Hotels',
    queryPrefix: 'hotels and stays in',
    includedType: 'lodging',
    icon: 'hotel',
  },
  dining: {
    label: 'Dining',
    headingWord: 'Places to Eat',
    queryPrefix: 'restaurants in',
    includedType: 'restaurant',
    icon: 'restaurant',
  },
  attractions: {
    label: 'Sights',
    headingWord: 'Things to See',
    queryPrefix: 'attractions and landmarks in',
    includedType: 'tourist_attraction',
    icon: 'landscape',
  },
};

const TRAVEL_MODES: { mode: RouteTravelMode; label: string; icon: string }[] = [
  { mode: 'DRIVING', label: 'Drive', icon: 'directions_car' },
  { mode: 'TRANSIT', label: 'Transit', icon: 'train' },
  { mode: 'WALKING', label: 'Walk', icon: 'directions_walk' },
  { mode: 'BICYCLING', label: 'Bike', icon: 'directions_bike' },
];

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
const MAPS_LIBRARIES: Array<'places' | 'routes' | 'marker'> = ['places', 'routes', 'marker'];

const PLACE_DETAIL_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'viewport',
  'rating',
  'userRatingCount',
  'regularOpeningHours',
  'photos',
  'googleMapsURI',
  'primaryTypeDisplayName',
  'websiteURI',
  'editorialSummary',
];

const VoyageContent: React.FC<VoyageScreenProps> = ({
  homeCity,
  onTriggerToast,
  onOpenChatWithPrompt,
}) => {
  const placesLib = useMapsLibrary('places');

  const [homeCityPlace, setHomeCityPlace] = useState<ResolvedPlaceSummary | null>(null);
  const [origin, setOrigin] = useState<ResolvedPlaceSummary | null>(null);
  const [destination, setDestination] = useState<ResolvedPlaceSummary | null>(null);
  const [routeTarget, setRouteTarget] = useState<ResolvedPlaceSummary | null>(null);
  const [travelMode, setTravelMode] = useState<RouteTravelMode>('DRIVING');
  const [routeInfo, setRouteInfo] = useState<RouteSummaryInfo | null>(null);
  const [isRouting, setIsRouting] = useState(false);

  const [activeCategory, setActiveCategory] = useState<PlaceCategoryKey>('hotels');
  const [customPlaceQuery, setCustomPlaceQuery] = useState('');
  const [discoveredPlaces, setDiscoveredPlaces] = useState<ResolvedPlaceSummary[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [mapExpanded, setMapExpanded] = useState(false);

  // Contextual Ask Aven state
  const [voyageInput, setVoyageInput] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const syncedHomeCityRef = useRef<string>('');

  const searchSinglePlace = useCallback(
    async (textQuery: string): Promise<ResolvedPlaceSummary | null> => {
      if (!placesLib || !textQuery.trim()) return null;
      const res = await placesLib.Place.searchByText({
        textQuery: textQuery.trim(),
        fields: PLACE_DETAIL_FIELDS,
        maxResultCount: 1,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });
      const first = res?.places?.[0];
      return first ? extractPlaceSummary(first) : null;
    },
    [placesLib]
  );

  // Automatically point Google Maps to the active account's Home City on load or when Home City changes
  useEffect(() => {
    const cleanCity = (homeCity || 'Malibu, CA').trim();
    if (!placesLib || !cleanCity) return;
    if (syncedHomeCityRef.current === cleanCity) return;

    let cancelled = false;
    syncedHomeCityRef.current = cleanCity;

    const loadHomeCity = async () => {
      try {
        const resolvedHome = await searchSinglePlace(cleanCity);
        if (cancelled || !resolvedHome) return;
        setHomeCityPlace(resolvedHome);
        setOrigin(resolvedHome);
        setSelectedPlaceId((prev) => prev ?? resolvedHome.id);
      } catch (err) {
        if (!cancelled) {
          checkAndDispatchQuotaError(err);
        }
      }
    };

    void loadHomeCity();
    return () => {
      cancelled = true;
    };
  }, [placesLib, homeCity, searchSinglePlace]);

  // Fetch suggested hotels (or dining/sights) whenever a destination is typed/selected
  const fetchCategoryPlaces = useCallback(
    async (dest: ResolvedPlaceSummary, category: PlaceCategoryKey, overrideQuery?: string) => {
      if (!placesLib) return;
      setIsSearchingPlaces(true);
      setPlacesError(null);

      try {
        const cfg = CATEGORY_CONFIG[category];
        const trimmedOverride = (overrideQuery || '').trim();
        const queryText = trimmedOverride
          ? `${trimmedOverride} near ${dest.displayName}`
          : `${cfg.queryPrefix} ${dest.displayName}`;

        const res = await placesLib.Place.searchByText({
          textQuery: queryText,
          includedType: trimmedOverride ? undefined : cfg.includedType,
          locationBias: {
            center: dest.location,
            radius: 15000,
          },
          fields: PLACE_DETAIL_FIELDS,
          maxResultCount: 6,
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        const mapped = (res?.places || [])
          .map(extractPlaceSummary)
          .filter((item): item is ResolvedPlaceSummary => item !== null);

        setDiscoveredPlaces(mapped);
        if (mapped.length === 0) {
          setPlacesError(`No ${cfg.label.toLowerCase()} found near ${dest.displayName}.`);
        }
      } catch (err) {
        const wasQuota = checkAndDispatchQuotaError(err);
        setDiscoveredPlaces([]);
        setPlacesError(
          wasQuota
            ? 'Google Maps Places quota reached.'
            : 'Unable to load nearby suggestions right now.'
        );
      } finally {
        setIsSearchingPlaces(false);
      }
    },
    [placesLib]
  );

  useEffect(() => {
    if (!placesLib || !destination) {
      setDiscoveredPlaces([]);
      setPlacesError(null);
      return;
    }
    void fetchCategoryPlaces(destination, activeCategory);
  }, [placesLib, destination, activeCategory, fetchCategoryPlaces]);

  const handleSelectDestination = (place: ResolvedPlaceSummary) => {
    setDestination(place);
    setRouteTarget(null);
    setSelectedPlaceId(place.id);
    setCustomPlaceQuery('');
    // Always surface hotel suggestions first whenever a new destination is entered
    setActiveCategory('hotels');
    onTriggerToast(`Finding hotels in ${place.displayName}...`);
  };

  const handleClearDestination = () => {
    setDestination(null);
    setRouteTarget(null);
    setDiscoveredPlaces([]);
    setPlacesError(null);
    setCustomPlaceQuery('');
    setRouteInfo(null);
    setSelectedPlaceId(origin?.id || null);
  };

  const handleUseHomeCityAsOrigin = () => {
    if (homeCityPlace) {
      setOrigin(homeCityPlace);
      if (!destination) {
        setSelectedPlaceId(homeCityPlace.id);
      }
      onTriggerToast(`Starting point set to ${homeCityPlace.displayName}.`);
    } else if (placesLib) {
      void searchSinglePlace(homeCity || 'Malibu, CA').then((res) => {
        if (res) {
          setHomeCityPlace(res);
          setOrigin(res);
          onTriggerToast(`Starting point set to ${res.displayName}.`);
        }
      });
    }
  };

  const handleUseMyLocationAsOrigin = () => {
    if (!navigator.geolocation) {
      onTriggerToast('Location is not available in this browser.');
      return;
    }
    onTriggerToast('Finding your current location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const myLoc: ResolvedPlaceSummary = {
          id: 'user-current-location',
          displayName: 'Current Location',
          formattedAddress: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
          location: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
        };
        setOrigin(myLoc);
        setSelectedPlaceId(myLoc.id);
        onTriggerToast('Starting point updated to your current location.');
      },
      () => {
        onTriggerToast('Location access was declined. You can type any starting city.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleRouteToPlace = (place: ResolvedPlaceSummary) => {
    if (!origin) {
      onTriggerToast('Add a starting city to calculate directions.');
      return;
    }
    setRouteTarget(place);
    setSelectedPlaceId(place.id);
    onTriggerToast(`Showing directions to ${place.displayName}...`);
  };

  const handleAskTripQuestion = async (queryOverride?: string) => {
    const q = (queryOverride || voyageInput).trim();
    if (!q) return;

    setIsSynthesizing(true);
    onTriggerToast('Thinking through your trip question...');

    const activeTarget = routeTarget || destination;
    const hotelNames =
      activeCategory === 'hotels' && discoveredPlaces.length > 0
        ? discoveredPlaces
            .slice(0, 4)
            .map((p) => p.displayName)
            .join(', ')
        : '';

    const contextSummary = [
      origin ? `Home/Origin: ${origin.displayName}` : '',
      activeTarget ? `Destination: ${activeTarget.displayName}` : '',
      routeInfo && !routeInfo.routeError
        ? `Route (${travelMode.toLowerCase()}): ${routeInfo.distanceText}, ${routeInfo.durationText}`
        : '',
      hotelNames ? `Suggested hotels nearby: ${hotelNames}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      const res = await fetch('/api/gemini/synth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: contextSummary ? `${q}\n\nTrip context: ${contextSummary}` : q,
          domain: 'voyage',
          model: 'gemini-3.1-flash-lite',
        }),
      });
      const data = await res.json();
      if (data.text) {
        setNoteText(data.text);
      }
    } catch {
      setNoteText(
        `“For '${q}': Check your route from ${origin?.displayName || homeCity}${
          activeTarget ? ` to ${activeTarget.displayName}` : ''
        } and select any hotel card below for directions.”`
      );
    } finally {
      setShowNote(true);
      setIsSynthesizing(false);
    }
  };

  const activeRouteDestination = routeTarget || destination;
  const googleMapsDirectionsUrl =
    origin && activeRouteDestination
      ? `https://www.google.com/maps/dir/?api=1&origin=${origin.location.lat},${origin.location.lng}&destination=${activeRouteDestination.location.lat},${activeRouteDestination.location.lng}&travelmode=${travelMode.toLowerCase()}`
      : null;

  const activeCategoryCfg = CATEGORY_CONFIG[activeCategory];

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto px-3 sm:px-6 space-y-5 pt-4 pb-12">
      {/* CALM TRIP PLANNER CARD */}
      <section className="rounded-2xl bg-surface p-5 sm:p-6 border border-outline-variant space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-body-sm text-xs text-primary font-medium">
                Travel
              </span>
              <span className="text-outline-variant">·</span>
              <span className="font-body-sm text-xs text-black/65">
                Home city: <strong className="font-semibold text-black">{homeCity || 'Malibu, CA'}</strong>
              </span>
            </div>
            <h2 className="font-headline-md text-2xl sm:text-3xl text-black font-normal leading-tight">
              {destination
                ? `${origin?.displayName || homeCity} to ${destination.displayName}`
                : 'Where are you heading?'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {TRAVEL_MODES.map((item) => (
              <button
                key={item.mode}
                type="button"
                onClick={() => setTravelMode(item.mode)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 border transition-colors ${
                  travelMode === item.mode
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-low text-black border-outline-variant hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Natural Starting Point & Destination Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <PlaceAutocompleteField
            label="Starting From"
            placeholder="Your home city or starting address..."
            valueText={origin?.displayName || homeCity || ''}
            iconName="home"
            onSelectPlace={(p) => {
              setOrigin(p);
              if (!destination) {
                setSelectedPlaceId(p.id);
              }
            }}
            rightAction={
              <div className="flex items-center gap-1 shrink-0">
                {origin?.id !== homeCityPlace?.id && homeCityPlace && (
                  <button
                    type="button"
                    onClick={handleUseHomeCityAsOrigin}
                    title={`Reset to home city (${homeCity})`}
                    className="text-primary hover:text-black px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-0.5 border border-outline-variant bg-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-[13px]">home</span>
                    <span className="hidden md:inline">Home</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleUseMyLocationAsOrigin}
                  title="Use my current location"
                  className="text-primary hover:text-black px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-0.5 border border-outline-variant bg-surface-container-low"
                >
                  <span className="material-symbols-outlined text-[13px]">my_location</span>
                  <span className="hidden md:inline">Near me</span>
                </button>
              </div>
            }
          />

          <PlaceAutocompleteField
            label="Destination"
            placeholder="Type a city or place to see hotels..."
            valueText={destination?.displayName || ''}
            iconName="location_on"
            onSelectPlace={handleSelectDestination}
            rightAction={
              destination ? (
                <button
                  type="button"
                  onClick={handleClearDestination}
                  title="Clear destination and return to home city"
                  className="text-black/60 hover:text-black p-1 rounded-lg hover:bg-surface-container transition-colors shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              ) : undefined
            }
          />
        </div>

        {/* Route Summary Strip (shown when a destination is selected) */}
        {destination && (
          <div className="rounded-xl bg-surface-container-low p-3.5 border border-outline-variant flex flex-wrap items-center justify-between gap-3">
            {isRouting ? (
              <div className="text-xs sm:text-sm text-black flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[18px] animate-spin">
                  progress_activity
                </span>
                <span>Finding the best route...</span>
              </div>
            ) : routeInfo ? (
              routeInfo.routeError ? (
                <div className="text-xs sm:text-sm text-secondary font-medium">
                  {routeInfo.routeError}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-5 sm:gap-7">
                    <div>
                      <div className="font-body-sm text-[11px] text-black/60">
                        {routeTarget ? 'Selected Hotel / Stop' : 'Destination'}
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-black">
                        {activeRouteDestination?.displayName || destination.displayName}
                      </div>
                    </div>
                    <div>
                      <div className="font-body-sm text-[11px] text-black/60">
                        Distance
                      </div>
                      <div className="font-body-md text-sm font-semibold text-black">
                        {routeInfo.distanceText}
                      </div>
                    </div>
                    <div>
                      <div className="font-body-sm text-[11px] text-black/60">
                        Estimated Time
                      </div>
                      <div className="font-body-md text-sm font-semibold text-primary">
                        {routeInfo.durationText}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {routeTarget && (
                      <button
                        type="button"
                        onClick={() => setRouteTarget(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-surface text-black border border-outline-variant text-xs font-medium hover:bg-surface-container"
                      >
                        City Route
                      </button>
                    )}
                    {googleMapsDirectionsUrl && (
                      <a
                        href={googleMapsDirectionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-medium flex items-center gap-1 hover:opacity-90"
                      >
                        <span>Open Directions</span>
                        <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                      </a>
                    )}
                  </div>
                </>
              )
            ) : (
              <div className="text-xs text-black/65">
                Calculating route from {origin?.displayName || homeCity} to {destination.displayName}...
              </div>
            )}
          </div>
        )}
      </section>

      {/* GOOGLE MAP & DESTINATION SNAPSHOT */}
      <section className="rounded-2xl bg-surface p-4 sm:p-5 border border-outline-variant space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline-sm text-base text-black font-semibold">
              {destination
                ? `${destination.displayName}`
                : origin?.displayName || homeCity || 'Your Home City'}
            </h3>
            <p className="font-body-sm text-xs text-black/65">
              {destination
                ? `Showing ${destination.displayName}${
                    discoveredPlaces.length > 0
                      ? ` · ${discoveredPlaces.length} ${activeCategoryCfg.label.toLowerCase()} pinned`
                      : ''
                  }`
                : 'Map centered on your saved home city. Type a destination above to explore hotels and routes.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {destination?.googleMapsURI && (
              <a
                href={destination.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-primary border border-outline-variant text-xs font-medium hover:bg-surface-container flex items-center gap-1"
              >
                <span>Google Maps</span>
                <span className="material-symbols-outlined text-[13px]">open_in_new</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setMapExpanded(true)}
              className="px-2.5 py-1.5 rounded-lg bg-surface-container-low text-black border border-outline-variant text-xs font-medium hover:bg-surface-container flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">open_in_full</span>
              <span>Expand</span>
            </button>
          </div>
        </div>

        {/* Optional quiet destination card with photo when a destination is selected */}
        {destination && (destination.photoUri || destination.editorialSummary) && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center p-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
            <div className={destination.photoUri ? 'md:col-span-2 space-y-1.5' : 'md:col-span-3 space-y-1.5'}>
              {destination.formattedAddress && (
                <p className="font-body-sm text-xs text-black/70 flex items-center gap-1">
                  <span className="material-symbols-outlined text-primary text-[15px]">
                    location_on
                  </span>
                  <span>{destination.formattedAddress}</span>
                </p>
              )}
              {destination.editorialSummary && (
                <p className="font-body-md text-sm text-black leading-relaxed">
                  {destination.editorialSummary}
                </p>
              )}
            </div>

            {destination.photoUri && (
              <div className="relative h-28 sm:h-32 rounded-xl overflow-hidden border border-outline-variant bg-surface-container">
                <img
                  src={destination.photoUri}
                  alt={destination.displayName}
                  className="w-full h-full object-cover"
                />
                {destination.photoAttribution && (
                  <div className="absolute bottom-1 right-1 bg-surface/90 px-1.5 py-0.5 rounded text-[10px] text-black">
                    {destination.photoAttribution}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!mapExpanded ? (
          <VoyageMapCanvas
            origin={origin}
            destination={destination}
            routeTarget={routeTarget}
            places={discoveredPlaces}
            selectedPlaceId={selectedPlaceId}
            travelMode={travelMode}
            heightClassName="h-72 sm:h-96"
            onSelectPlaceId={setSelectedPlaceId}
            onRouteToPlace={handleRouteToPlace}
            onRouteComputed={setRouteInfo}
            onRouteLoadingChange={setIsRouting}
          />
        ) : (
          <div className="w-full h-72 sm:h-96 rounded-xl border border-outline-variant bg-surface-container flex items-center justify-center text-xs text-black/65">
            Map open in expanded view
          </div>
        )}
      </section>

      {/* AUTOMATIC HOTEL SUGGESTIONS FOR CHOSEN DESTINATION */}
      {destination && (
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline-md text-xl text-black font-normal">
                {activeCategoryCfg.headingWord} in {destination.displayName}
              </h3>
              <p className="font-body-sm text-xs text-black/65">
                Live recommendations from Google Places
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {(Object.keys(CATEGORY_CONFIG) as PlaceCategoryKey[]).map((key) => {
                const cfg = CATEGORY_CONFIG[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setCustomPlaceQuery('');
                      setActiveCategory(key);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 border transition-colors ${
                      activeCategory === key && !customPlaceQuery
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-black border-outline-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">{cfg.icon}</span>
                    <span>{cfg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter within destination */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (destination && customPlaceQuery.trim()) {
                void fetchCategoryPlaces(destination, activeCategory, customPlaceQuery);
              }
            }}
            className="flex items-center gap-2 bg-surface rounded-xl px-3 py-1.5 border border-outline-variant focus-within:border-primary"
          >
            <span className="material-symbols-outlined text-primary text-[18px]">search</span>
            <input
              type="text"
              value={customPlaceQuery}
              onChange={(e) => setCustomPlaceQuery(e.target.value)}
              placeholder={`Refine search in ${destination.displayName} (e.g., boutique hotel, spa resort, coffee)...`}
              className="w-full bg-transparent text-sm text-black placeholder:text-black/45 focus:outline-none py-1 min-w-0"
            />
            <button
              type="submit"
              disabled={!destination || isSearchingPlaces}
              className="px-3 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-black border border-outline-variant text-xs font-medium shrink-0 disabled:opacity-50"
            >
              Search
            </button>
          </form>

          {isSearchingPlaces ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-xl bg-surface-container-low border border-outline-variant animate-pulse"
                />
              ))}
            </div>
          ) : placesError ? (
            <div className="rounded-xl bg-surface p-4 border border-outline-variant text-sm text-black">
              {placesError}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {discoveredPlaces.map((place) => {
                const isSelected = selectedPlaceId === place.id;
                return (
                  <div
                    key={place.id}
                    className={`rounded-xl bg-surface p-3.5 border transition-all flex flex-col justify-between space-y-3 ${
                      isSelected
                        ? 'border-primary ring-1 ring-primary/25'
                        : 'border-outline-variant hover:border-primary/45'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {place.photoUri && (
                        <div className="relative h-36 w-full rounded-lg overflow-hidden border border-outline-variant bg-surface-container">
                          <img
                            src={place.photoUri}
                            alt={place.displayName}
                            className="w-full h-full object-cover"
                          />
                          {place.photoAttribution && (
                            <span className="absolute bottom-1 right-1 bg-surface/90 px-1.5 py-0.5 rounded text-[10px] text-black">
                              {place.photoAttribution}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {place.primaryTypeDisplayName && (
                            <div className="font-body-sm text-[11px] text-primary font-medium">
                              {place.primaryTypeDisplayName}
                            </div>
                          )}
                          <h4 className="font-headline-sm text-base text-black font-semibold leading-snug">
                            {place.displayName}
                          </h4>
                        </div>
                        {typeof place.rating === 'number' && (
                          <div className="shrink-0 px-2 py-0.5 rounded-lg bg-secondary-container text-secondary font-body-sm text-xs font-semibold">
                            ★ {place.rating.toFixed(1)}
                            {typeof place.userRatingCount === 'number'
                              ? ` (${place.userRatingCount.toLocaleString()})`
                              : ''}
                          </div>
                        )}
                      </div>

                      {place.formattedAddress && (
                        <p className="text-xs text-black/70 leading-snug">
                          {place.formattedAddress}
                        </p>
                      )}

                      {place.openingHoursSummary && (
                        <p className="text-xs text-black/60">
                          {place.openingHoursSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-outline-variant/70">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPlaceId(place.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-black border border-outline-variant text-xs font-medium"
                        >
                          Show on Map
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRouteToPlace(place)}
                          className="px-2.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-medium hover:opacity-90"
                        >
                          Directions
                        </button>
                      </div>

                      {place.googleMapsURI && (
                        <a
                          href={place.googleMapsURI}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-primary underline flex items-center gap-0.5"
                        >
                          <span>Maps</span>
                          <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* CONTEXTUAL ASK AVEN TRAVEL ASSISTANT */}
      <section className="rounded-2xl bg-surface p-4 sm:p-5 border border-outline-variant space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary-container flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-[18px]">chat_bubble_outline</span>
            </div>
            <div>
              <h3 className="font-headline-sm text-sm sm:text-base text-black font-semibold leading-tight">
                Ask Aven About This Trip
              </h3>
              <p className="font-body-sm text-xs text-black/60">
                Neighborhood advice, stays &amp; packing notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenChatWithPrompt(
                voyageInput ||
                  (destination
                    ? `Help me plan a trip from ${origin?.displayName || homeCity} to ${destination.displayName}`
                    : `Help me plan a trip starting from ${origin?.displayName || homeCity}`)
              )
            }
            className="text-xs font-medium text-primary underline"
          >
            Open Full Chat
          </button>
        </div>

        <div className="flex items-center gap-2 bg-surface-container-low rounded-xl px-3 py-1.5 border border-outline-variant focus-within:border-primary">
          <span className="material-symbols-outlined text-primary text-[18px]">
            travel_explore
          </span>
          <input
            className="w-full bg-transparent text-black text-sm placeholder:text-black/45 focus:outline-none py-1 min-w-0"
            value={voyageInput}
            onChange={(e) => setVoyageInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAskTripQuestion();
            }}
            placeholder={
              destination
                ? `Ask about stays, best time to visit, or things to bring for ${destination.displayName}...`
                : 'Ask a travel question or type a destination above...'
            }
            type="text"
          />
          <button
            type="button"
            onClick={() => void handleAskTripQuestion()}
            disabled={isSynthesizing}
            className="bg-primary text-on-primary px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 disabled:opacity-40"
          >
            <span>{isSynthesizing ? '...' : 'Ask'}</span>
            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
          </button>
        </div>

        {showNote && (
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-body-sm text-xs text-primary font-semibold">
                Aven Trip Note
              </span>
              <button
                type="button"
                onClick={() => setShowNote(false)}
                className="text-black/60 hover:text-black"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
            <p className="font-body-md text-sm text-black leading-relaxed">{noteText}</p>
          </div>
        )}
      </section>

      {/* EXPANDED MAP MODAL */}
      {mapExpanded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-4xl bg-surface border border-outline-variant rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
              <div>
                <h3 className="font-headline-sm text-base text-black font-semibold">
                  {destination?.displayName || origin?.displayName || homeCity || 'Map View'}
                </h3>
                {routeInfo && !routeInfo.routeError && (
                  <span className="font-body-sm text-xs text-primary font-medium">
                    {routeInfo.distanceText} · {routeInfo.durationText}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMapExpanded(false)}
                className="text-black/60 hover:text-black"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <VoyageMapCanvas
              origin={origin}
              destination={destination}
              routeTarget={routeTarget}
              places={discoveredPlaces}
              selectedPlaceId={selectedPlaceId}
              travelMode={travelMode}
              heightClassName="h-[65vh]"
              onSelectPlaceId={setSelectedPlaceId}
              onRouteToPlace={handleRouteToPlace}
              onRouteComputed={setRouteInfo}
              onRouteLoadingChange={setIsRouting}
            />

            <button
              type="button"
              onClick={() => setMapExpanded(false)}
              className="w-full py-2 rounded-xl bg-surface-container-low text-black border border-outline-variant text-xs font-medium hover:bg-surface-container"
            >
              Close Map
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const VoyageScreen: React.FC<VoyageScreenProps> = (props) => {
  if (!MAPS_API_KEY) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-8">
        <div className="rounded-xl bg-surface p-6 border border-outline-variant text-black space-y-2">
          <h2 className="font-headline-sm text-lg font-semibold">
            Google Maps API Key Not Configured
          </h2>
          <p className="text-sm text-black/75">
            Please configure <code>VITE_GOOGLE_MAPS_API_KEY</code> in AI Studio Secrets to enable
            live Google Maps, Places discovery, and Route calculation in the Travel section.
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={MAPS_LIBRARIES}
      language="en"
      region="US"
    >
      <VoyageContent {...props} />
    </APIProvider>
  );
};
