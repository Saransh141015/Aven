import React, { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { checkAndDispatchQuotaError, toLatLngLiteral } from '../../utils/mapsQuota';

export interface ResolvedPlaceSummary {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: google.maps.LatLngLiteral;
  viewport?: google.maps.LatLngBounds | null;
  rating?: number | null;
  userRatingCount?: number | null;
  photoUri?: string | null;
  photoAttribution?: string | null;
  editorialSummary?: string | null;
  googleMapsURI?: string | null;
  primaryTypeDisplayName?: string | null;
  websiteURI?: string | null;
  openingHoursSummary?: string | null;
}

export function extractPlaceSummary(place: google.maps.places.Place): ResolvedPlaceSummary | null {
  const loc = toLatLngLiteral(place.location);
  if (!loc) return null;
  const firstPhoto = place.photos?.[0];
  let photoUri: string | null = null;
  let photoAttribution: string | null = null;
  if (firstPhoto) {
    try {
      photoUri = firstPhoto.getURI({ maxWidth: 960 });
      const attr = firstPhoto.authorAttributions?.[0];
      if (attr?.displayName) {
        photoAttribution = attr.displayName;
      }
    } catch {
      photoUri = null;
    }
  }

  return {
    id: place.id || `${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}`,
    displayName: place.displayName || place.formattedAddress || 'Selected Location',
    formattedAddress: place.formattedAddress || '',
    location: loc,
    viewport: place.viewport ?? null,
    rating: place.rating ?? null,
    userRatingCount: place.userRatingCount ?? null,
    photoUri,
    photoAttribution,
    editorialSummary: place.editorialSummary ?? null,
    googleMapsURI: place.googleMapsURI ?? null,
    primaryTypeDisplayName: place.primaryTypeDisplayName ?? null,
    websiteURI: place.websiteURI ?? null,
    openingHoursSummary: place.regularOpeningHours?.weekdayDescriptions?.[0] ?? null,
  };
}

interface PlaceAutocompleteFieldProps {
  label: string;
  placeholder: string;
  valueText: string;
  iconName: string;
  onSelectPlace: (place: ResolvedPlaceSummary) => void;
  rightAction?: React.ReactNode;
}

export const PlaceAutocompleteField: React.FC<PlaceAutocompleteFieldProps> = ({
  label,
  placeholder,
  valueText,
  iconName,
  onSelectPlace,
  rightAction,
}) => {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState(valueText);
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(valueText);
  }, [valueText]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!placesLib || !isFocused) return;
    const trimmed = inputValue.trim();
    if (trimmed.length < 2 || trimmed === valueText) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        setIsLoading(true);
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
        });
        if (!cancelled) {
          setSuggestions(res?.suggestions || []);
        }
      } catch (err) {
        if (!cancelled) {
          checkAndDispatchQuotaError(err);
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [placesLib, inputValue, isFocused, valueText]);

  const handleChooseSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    try {
      setIsLoading(true);
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
          'rating',
          'userRatingCount',
          'photos',
          'editorialSummary',
          'googleMapsURI',
          'primaryTypeDisplayName',
        ],
      });
      const summary = extractPlaceSummary(place);
      if (summary) {
        setInputValue(summary.displayName);
        onSelectPlace(summary);
      }
      sessionTokenRef.current = null;
      setSuggestions([]);
      setIsFocused(false);
    } catch (err) {
      checkAndDispatchQuotaError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placesLib || !inputValue.trim()) return;
    try {
      setIsLoading(true);
      const res = await placesLib.Place.searchByText({
        textQuery: inputValue.trim(),
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
          'rating',
          'userRatingCount',
          'photos',
          'editorialSummary',
          'googleMapsURI',
          'primaryTypeDisplayName',
        ],
        maxResultCount: 1,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });
      const first = res?.places?.[0];
      if (first) {
        const summary = extractPlaceSummary(first);
        if (summary) {
          setInputValue(summary.displayName);
          onSelectPlace(summary);
          setSuggestions([]);
          setIsFocused(false);
        }
      }
    } catch (err) {
      checkAndDispatchQuotaError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const showGoButton = inputValue.trim().length >= 2 && inputValue.trim() !== valueText.trim();

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      <label className="font-body-sm text-xs font-medium text-black">
        {label}
      </label>
      <form
        onSubmit={handleSubmitTextSearch}
        className="flex items-center gap-2 bg-surface rounded-xl px-3 py-2 border border-outline-variant focus-within:border-primary transition-colors"
      >
        <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
          {iconName}
        </span>
        <input
          type="text"
          value={inputValue}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-transparent text-black text-sm placeholder:text-black/45 focus:outline-none min-w-0"
        />
        {isLoading && (
          <span className="font-body-sm text-xs text-primary shrink-0">...</span>
        )}
        {!isLoading && showGoButton && (
          <button
            type="submit"
            className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-xs font-medium hover:opacity-90 shrink-0"
          >
            Go
          </button>
        )}
        {rightAction}
      </form>

      {isFocused && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full mt-1 z-30 bg-surface border border-outline-variant rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-outline-variant/60">
          {suggestions.map((s, idx) => (
            <li
              key={s.placePrediction?.placeId || idx}
              onMouseDown={(e) => {
                e.preventDefault();
                void handleChooseSuggestion(s);
              }}
              className="px-3 py-2.5 text-xs sm:text-sm text-black hover:bg-surface-container cursor-pointer flex items-start gap-2 transition-colors"
            >
              <span className="material-symbols-outlined text-primary text-[16px] mt-0.5 shrink-0">
                location_on
              </span>
              <div className="min-w-0">
                <div className="font-medium text-black truncate">
                  {s.placePrediction?.mainText?.text || s.placePrediction?.text.text}
                </div>
                {s.placePrediction?.secondaryText?.text && (
                  <div className="text-[11px] text-black/65 truncate">
                    {s.placePrediction.secondaryText.text}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
