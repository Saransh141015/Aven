import React, { useEffect, useRef } from 'react';
import {
  Map as GoogleMapView,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { checkAndDispatchQuotaError } from '../../utils/mapsQuota';
import { ResolvedPlaceSummary } from './PlaceAutocompleteField';

export type RouteTravelMode = 'DRIVING' | 'TRANSIT' | 'WALKING' | 'BICYCLING';

export interface RouteSummaryInfo {
  distanceText: string;
  durationText: string;
  distanceMeters: number;
  durationMillis: number;
  stepsCount: number;
  warnings: string[];
  routeError?: string | null;
}

interface MarkerWithInfoProps {
  place: ResolvedPlaceSummary;
  pinBackground: string;
  pinBorderColor: string;
  pinGlyphColor: string;
  badgeLabel: string;
  isSelected: boolean;
  onSelect: (id: string | null) => void;
  onRouteToPlace?: (place: ResolvedPlaceSummary) => void;
}

const PlaceAdvancedMarker: React.FC<MarkerWithInfoProps> = ({
  place,
  pinBackground,
  pinBorderColor,
  pinGlyphColor,
  badgeLabel,
  isSelected,
  onSelect,
  onRouteToPlace,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.displayName}
        onClick={() => onSelect(isSelected ? null : place.id)}
      >
        <Pin
          background={pinBackground}
          borderColor={pinBorderColor}
          glyphColor={pinGlyphColor}
          scale={isSelected ? 1.25 : 1}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-1 text-black space-y-1.5 font-body-sm">
            <div className="text-[11px] font-medium text-primary">
              {badgeLabel}
            </div>
            <div className="font-semibold text-sm text-black leading-snug">
              {place.displayName}
            </div>
            {place.formattedAddress && (
              <div className="text-xs text-black/80 leading-snug">{place.formattedAddress}</div>
            )}
            {typeof place.rating === 'number' && (
              <div className="text-xs font-medium text-black flex items-center gap-1">
                <span>★ {place.rating.toFixed(1)}</span>
                {typeof place.userRatingCount === 'number' && (
                  <span className="text-black/70">
                    ({place.userRatingCount.toLocaleString()} reviews)
                  </span>
                )}
              </div>
            )}
            <div className="flex items-center gap-2 pt-1">
              {onRouteToPlace && (
                <button
                  type="button"
                  onClick={() => onRouteToPlace(place)}
                  className="px-2 py-1 rounded bg-primary text-white text-[11px] font-medium hover:opacity-90"
                >
                  Route Here
                </button>
              )}
              {place.googleMapsURI && (
                <a
                  href={place.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] underline font-medium text-primary"
                >
                  Open in Maps
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface RouteControllerProps {
  origin: ResolvedPlaceSummary | null;
  destination: ResolvedPlaceSummary | null;
  routeTarget: ResolvedPlaceSummary | null;
  travelMode: RouteTravelMode;
  onRouteComputed: (info: RouteSummaryInfo | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
}

const RouteAndViewportController: React.FC<RouteControllerProps> = ({
  origin,
  destination,
  routeTarget,
  travelMode,
  onRouteComputed,
  onRouteLoadingChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const targetDestination = routeTarget || destination;

  // Adjust map viewport cleanly to destination, or to home city origin before a destination is chosen
  useEffect(() => {
    if (!map || (origin && targetDestination)) return;
    if (destination?.viewport) {
      map.fitBounds(destination.viewport);
    } else if (destination?.location) {
      map.panTo(destination.location);
      map.setZoom(13);
    } else if (origin?.viewport) {
      map.fitBounds(origin.viewport);
    } else if (origin?.location) {
      map.panTo(origin.location);
      map.setZoom(12);
    }
  }, [map, destination, origin, targetDestination]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!routesLib || !map || !origin || !targetDestination) {
      onRouteComputed(null);
      return;
    }

    // Skip identical coordinate route calculation
    const samePoint =
      Math.abs(origin.location.lat - targetDestination.location.lat) < 0.0005 &&
      Math.abs(origin.location.lng - targetDestination.location.lng) < 0.0005;
    if (samePoint) {
      onRouteComputed(null);
      return;
    }

    let cancelled = false;
    onRouteLoadingChange(true);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: origin.location,
      destination: targetDestination.location,
      travelMode: travelMode as google.maps.TravelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs', 'localizedValues'],
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    };

    routesLib.Route.computeRoutes(request)
      .then((response) => {
        if (cancelled) return;
        onRouteLoadingChange(false);

        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          onRouteComputed({
            distanceText: 'Unavailable',
            durationText: 'Unavailable',
            distanceMeters: 0,
            durationMillis: 0,
            stepsCount: 0,
            warnings: [],
            routeError: `No ${travelMode.toLowerCase()} route available between these locations.`,
          });
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#244f46',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const distanceMeters = primaryRoute.distanceMeters ?? 0;
        const durationMillis = primaryRoute.durationMillis ?? 0;
        const totalSteps =
          primaryRoute.legs?.reduce((sum, leg) => sum + (leg.steps?.length || 0), 0) ?? 0;

        const fallbackDist =
          distanceMeters >= 1000
            ? `${(distanceMeters / 1000).toFixed(1)} km`
            : `${distanceMeters} m`;
        const totalMins = Math.round(durationMillis / 60000);
        const fallbackDur =
          totalMins >= 60
            ? `${Math.floor(totalMins / 60)} hr ${totalMins % 60} min`
            : `${Math.max(1, totalMins)} min`;

        onRouteComputed({
          distanceText: primaryRoute.localizedValues?.distance || fallbackDist,
          durationText: primaryRoute.localizedValues?.duration || fallbackDur,
          distanceMeters,
          durationMillis,
          stepsCount: totalSteps,
          warnings: primaryRoute.warnings || [],
          routeError: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        onRouteLoadingChange(false);
        const wasQuota = checkAndDispatchQuotaError(err);
        onRouteComputed({
          distanceText: '—',
          durationText: '—',
          distanceMeters: 0,
          durationMillis: 0,
          stepsCount: 0,
          warnings: [],
          routeError: wasQuota
            ? 'Google Maps routing quota reached.'
            : `Unable to compute ${travelMode.toLowerCase()} route between these points.`,
        });
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [
    routesLib,
    map,
    origin,
    targetDestination,
    travelMode,
    onRouteComputed,
    onRouteLoadingChange,
  ]);

  return null;
};

interface VoyageMapCanvasProps {
  origin: ResolvedPlaceSummary | null;
  destination: ResolvedPlaceSummary | null;
  routeTarget: ResolvedPlaceSummary | null;
  places: ResolvedPlaceSummary[];
  selectedPlaceId: string | null;
  travelMode: RouteTravelMode;
  heightClassName: string;
  onSelectPlaceId: (id: string | null) => void;
  onRouteToPlace: (place: ResolvedPlaceSummary) => void;
  onRouteComputed: (info: RouteSummaryInfo | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
}

export const VoyageMapCanvas: React.FC<VoyageMapCanvasProps> = ({
  origin,
  destination,
  routeTarget,
  places,
  selectedPlaceId,
  travelMode,
  heightClassName,
  onSelectPlaceId,
  onRouteToPlace,
  onRouteComputed,
  onRouteLoadingChange,
}) => {
  const initialCenter = destination?.location || origin?.location || { lat: 34.0259, lng: -118.7798 };

  return (
    <div className={`w-full ${heightClassName} rounded-xl overflow-hidden border border-outline-variant bg-surface-container`}>
      <GoogleMapView
        mapId="DEMO_MAP_ID"
        defaultCenter={initialCenter}
        defaultZoom={12}
        gestureHandling="greedy"
        fullscreenControl={false}
        streetViewControl={false}
        mapTypeControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <RouteAndViewportController
          origin={origin}
          destination={destination}
          routeTarget={routeTarget}
          travelMode={travelMode}
          onRouteComputed={onRouteComputed}
          onRouteLoadingChange={onRouteLoadingChange}
        />

        {origin && (
          <PlaceAdvancedMarker
            place={origin}
            pinBackground="#8b603d"
            pinBorderColor="#52341b"
            pinGlyphColor="#ffffff"
            badgeLabel="Starting Point"
            isSelected={selectedPlaceId === origin.id}
            onSelect={onSelectPlaceId}
          />
        )}

        {destination && (
          <PlaceAdvancedMarker
            place={destination}
            pinBackground="#244f46"
            pinBorderColor="#0e3029"
            pinGlyphColor="#ffffff"
            badgeLabel="Destination"
            isSelected={selectedPlaceId === destination.id}
            onSelect={onSelectPlaceId}
          />
        )}

        {places.map((p) => (
          <PlaceAdvancedMarker
            key={p.id}
            place={p}
            pinBackground="#485966"
            pinBorderColor="#172530"
            pinGlyphColor="#ffffff"
            badgeLabel={p.primaryTypeDisplayName || 'Point of Interest'}
            isSelected={selectedPlaceId === p.id}
            onSelect={onSelectPlaceId}
            onRouteToPlace={onRouteToPlace}
          />
        ))}
      </GoogleMapView>
    </div>
  );
};
