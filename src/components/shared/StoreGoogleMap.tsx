/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, RefreshCw, Search } from 'lucide-react';
import type { Business } from '../../types/domain';

export const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

const DEFAULT_LAHORE_CENTER: google.maps.LatLngLiteral = { lat: 31.5102, lng: 74.3441 };

function parseLatLngFromUrl(mapsUrl?: string): google.maps.LatLngLiteral | null {
  if (!mapsUrl) return null;
  const atMatch = mapsUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
  }
  const qMatch = mapsUrl.match(/[?&](?:q|ll|query)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) {
    return { lat: Number(qMatch[1]), lng: Number(qMatch[2]) };
  }
  return null;
}

interface StoreMapContentProps {
  business: Business;
}

const StoreMapContent: React.FC<StoreMapContentProps> = ({ business }) => {
  const placesLib = useMapsLibrary('places');
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const parsedFromUrl = parseLatLngFromUrl(business.mapsUrl);
  const [position, setPosition] = useState<google.maps.LatLngLiteral>(
    parsedFromUrl || DEFAULT_LAHORE_CENTER,
  );
  const [resolvedLabel, setResolvedLabel] = useState<string>(
    `${business.address || 'Plot 14, Main Boulevard, Gulberg III'}, ${business.city}`,
  );
  const lastSearchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const urlPos = parseLatLngFromUrl(business.mapsUrl);
    if (urlPos) {
      setPosition(urlPos);
      setResolvedLabel(`${business.address || business.name}, ${business.city}`);
      return;
    }
    if (!placesLib) return;

    const queryText = `${business.address || business.name}, ${business.city}, Pakistan`;
    const searchKey = `${business.id}::${queryText}`;
    if (lastSearchKeyRef.current === searchKey) return;
    lastSearchKeyRef.current = searchKey;

    let cancelled = false;

    placesLib.Place.searchByText({
      textQuery: queryText,
      fields: ['location', 'displayName', 'formattedAddress'],
      maxResultCount: 1,
    })
      .then((res) => {
        if (cancelled) return;
        const first = res.places?.[0];
        if (first?.location) {
          setPosition({
            lat: first.location.lat(),
            lng: first.location.lng(),
          });
          if (first.formattedAddress) {
            setResolvedLabel(first.formattedAddress);
          }
        }
      })
      .catch(() => {
        // Keep default Lahore coordinates on failure and retain searchKey latch so no retry loop occurs.
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, business.id, business.name, business.address, business.city, business.mapsUrl]);

  return (
    <div className="w-full h-[320px] sm:h-[360px] rounded-xl overflow-hidden border border-slate-200">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        center={position}
        defaultCenter={parsedFromUrl || DEFAULT_LAHORE_CENTER}
        defaultZoom={15}
        gestureHandling="cooperative"
        internalUsageAttributionIds={['gmp_git_agentskills_v1']}
        className="w-full h-full"
      >
        <AdvancedMarker
          ref={markerRef}
          position={position}
          title={business.name}
          onClick={() => setInfoOpen(true)}
        >
          <Pin background="#15803D" borderColor="#14532D" glyphColor="#FFFFFF" />
        </AdvancedMarker>

        {infoOpen && marker && (
          <InfoWindow
            anchor={marker}
            maxWidth={260}
            onCloseClick={() => setInfoOpen(false)}
          >
            <div className="space-y-1 text-slate-900 pr-2">
              <div className="text-xs font-bold">{business.name}</div>
              <div className="text-[11px] text-slate-600 leading-snug">{resolvedLabel}</div>
              <div className="text-[11px] font-medium text-emerald-700">
                Open {business.openingHours || '08:00 AM'} – {business.closingHours || '11:30 PM'}
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

export const StoreGoogleMap: React.FC<{ business: Business }> = ({ business }) => {
  if (!MAPS_API_KEY) {
    return (
      <div className="min-h-[300px] flex flex-col items-center justify-center p-6 text-center space-y-2.5 bg-[#F7F9F8] rounded-xl border border-slate-200">
        <MapPin className="w-8 h-8 text-emerald-700" />
        <div className="text-sm font-semibold text-slate-900">{business.name} — {business.city}</div>
        <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
          Interactive map preview requires <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code>.
          Use the Google Maps Directions link to open turn-by-turn navigation directly.
        </p>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['marker', 'places']}
      language="en"
      region="PK"
    >
      <StoreMapContent business={business} />
    </APIProvider>
  );
};

// ---------------------------------------------------------------------------
// Places (New) Autocomplete Hook & Checkout Input (per example_autocomplete.md)
// ---------------------------------------------------------------------------

type UseAutocompleteSuggestionsReturn = {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  resetSession: () => void;
};

function serializeLatLngVal(
  pt: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined,
): string {
  if (!pt) return '';
  const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return `${lat},${lng}`;
}

function serializeAutocompleteOptions(
  opts: Partial<google.maps.places.AutocompleteRequest>,
): string {
  const b = opts.locationBias;
  let biasKey = '';
  if (b) {
    if (typeof b === 'string') biasKey = b;
    else if ('radius' in b && b.center) biasKey = `c:${serializeLatLngVal(b.center)}:${b.radius}`;
    else if ('lat' in b) biasKey = `p:${serializeLatLngVal(b)}`;
  }
  return [
    opts.language ?? '',
    opts.region ?? '',
    opts.includedPrimaryTypes?.join(',') ?? '',
    opts.includedRegionCodes?.join(',') ?? '',
    biasKey,
  ].join('|');
}

function useAutocompleteSuggestions(
  inputString: string,
  requestOptions: Partial<google.maps.places.AutocompleteRequest> = {},
): UseAutocompleteSuggestionsReturn {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const requestOptionsRef = useRef(requestOptions);

  useEffect(() => {
    requestOptionsRef.current = requestOptions;
  });

  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const optionsKey = serializeAutocompleteOptions(requestOptions);

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${optionsKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        ...requestOptionsRef.current,
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          setError(err instanceof Error ? err : new Error(String(err)));
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, optionsKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    retry,
    resetSession,
  };
}

interface AutocompleteInnerProps {
  onSelectAddress: (formattedAddress: string, detectedCity?: string) => void;
}

const CheckoutAddressSearchInner: React.FC<AutocompleteInnerProps> = ({ onSelectAddress }) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(query, {
    includedRegionCodes: ['pk'],
    language: 'en',
  });

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: ['formattedAddress', 'addressComponents', 'location'],
        });
        const formatted = place.formattedAddress || suggestion.placePrediction.text.text;
        const locality = place.addressComponents?.find(
          (c) => c.types.includes('locality') || c.types.includes('administrative_area_level_2'),
        )?.longText;
        onSelectAddress(formatted, locality || undefined);
        setQuery('');
        setOpen(false);
        resetSession();
      } catch {
        onSelectAddress(suggestion.placePrediction.text.text);
        setOpen(false);
        resetSession();
      }
    },
    [placesLib, onSelectAddress, resetSession],
  );

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search street, society, or block via Google Places (Pakistan)..."
          className="w-full min-h-[40px] pl-8 pr-20 py-2 text-xs bg-emerald-50/50 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
        />
        {isLoading && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-emerald-700 font-medium">
            Searching...
          </span>
        )}
      </div>

      {error && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
          <span>Address suggestions unavailable. Enter address manually below.</span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1 font-semibold underline ml-2"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {open && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 divide-y divide-slate-100 max-h-56 overflow-y-auto">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelect(suggestion)}
                  className="w-full px-3.5 py-2.5 text-left text-xs text-slate-800 hover:bg-emerald-50 flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const CheckoutAddressAutocomplete: React.FC<AutocompleteInnerProps> = ({ onSelectAddress }) => {
  if (!MAPS_API_KEY) return null;
  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places']}
      language="en"
      region="PK"
    >
      <CheckoutAddressSearchInner onSelectAddress={onSelectAddress} />
    </APIProvider>
  );
};
