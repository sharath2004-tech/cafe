export interface SavedLocation {
  lat: number;
  lng: number;
  updatedAt: number;
}

const LOCATION_KEY = 'urban_crave_customer_location_v1';

export function getSavedCustomerLocation(): SavedLocation | null {
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.lat === 'number' &&
      typeof parsed?.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return parsed as SavedLocation;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCustomerLocation(lat: number, lng: number): SavedLocation {
  const loc: SavedLocation = { lat, lng, updatedAt: Date.now() };
  try {
    localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
  } catch {
    // ignore storage errors
  }
  return loc;
}

export function requestCustomerLocation(): Promise<SavedLocation | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve(saveCustomerLocation(pos.coords.latitude, pos.coords.longitude));
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}
