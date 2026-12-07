export function checkAndDispatchQuotaError(err: unknown): boolean {
  if (!err) return false;
  const errObj = err as { status?: string | number; code?: string | number; message?: string };
  const rawMessage =
    typeof err === 'string'
      ? err
      : `${errObj.status ?? ''} ${errObj.code ?? ''} ${errObj.message ?? String(err)}`;

  const upper = rawMessage.toUpperCase();

  // Never trigger quota banner on empty search results or aborted fetches
  if (upper.includes('ZERO_RESULTS') || upper.includes('ABORT')) {
    return false;
  }

  const isQuota =
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVERQUOTAMAPERROR') ||
    upper.includes('QUOTAEXCEEDED') ||
    upper.includes('QUOTA_EXCEEDED') ||
    errObj.status === 429 ||
    errObj.code === 429 ||
    /\b429\b/.test(upper);

  if (isQuota) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

export function toLatLngLiteral(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): google.maps.LatLngLiteral | null {
  if (!loc) return null;
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    const ll = loc as google.maps.LatLng;
    return { lat: ll.lat(), lng: ll.lng() };
  }
  const lit = loc as google.maps.LatLngLiteral;
  if (typeof lit.lat === 'number' && typeof lit.lng === 'number') {
    return { lat: lit.lat, lng: lit.lng };
  }
  return null;
}
