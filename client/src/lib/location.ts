export interface ReverseGeocodedLocation {
  latitude: number;
  longitude: number;
  addressText: string;
  locality: string;
  city: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: {
    neighbourhood?: string;
    suburb?: string;
    city_district?: string;
    village?: string;
    town?: string;
    city?: string;
    municipality?: string;
    county?: string;
    state_district?: string;
    road?: string;
    house_number?: string;
    building?: string;
    postcode?: string;
  };
}

interface NominatimSearchResult {
  lat?: string;
  lon?: string;
}

export async function forwardGeocode(locality: string, city: string): Promise<{ latitude: number; longitude: number }> {
  const query = [locality.trim(), city.trim(), "India"].filter(Boolean).join(", ");
  if (!locality.trim() && !city.trim()) {
    throw new Error("Enter a locality or city before looking it up.");
  }

  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "1" });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error("OpenStreetMap could not find this locality. You can still search the city.");
  }

  const results = await response.json() as NominatimSearchResult[];
  const latitude = Number(results[0]?.lat);
  const longitude = Number(results[0]?.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error("OpenStreetMap did not find this locality. You can still search the city.");
  }

  return { latitude, longitude };
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<ReverseGeocodedLocation> {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "18",
    addressdetails: "1",
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error("OpenStreetMap could not look up this address. You can enter it manually.");
  }

  const result = await response.json() as NominatimResponse;
  const address = result.address ?? {};
  const locality =
    address.neighbourhood ??
    address.suburb ??
    address.city_district ??
    address.village ??
    address.town ??
    address.city ??
    address.county ??
    "";
  const city =
    address.city ??
    address.town ??
    address.municipality ??
    address.village ??
    address.county ??
    address.state_district ??
    "";
  const addressLine = [
    [address.house_number, address.road].filter(Boolean).join(" "),
    address.building,
    address.neighbourhood ?? address.suburb,
    address.postcode,
  ].filter(Boolean);
  const addressText = addressLine.length > 0 ? addressLine.join(", ") : result.display_name ?? "";
  if (!addressText && !locality && !city) {
    throw new Error("OpenStreetMap did not find an address here. You can enter it manually.");
  }

  return {
    latitude,
    longitude,
    addressText,
    locality,
    city,
  };
}

export function distanceKmBetween(
  latitude: number,
  longitude: number,
  targetLatitude: number,
  targetLongitude: number,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(targetLatitude - latitude);
  const longitudeDelta = radians(targetLongitude - longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(latitude)) *
      Math.cos(radians(targetLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const clamped = Math.min(1, Math.max(0, a));
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));
}
