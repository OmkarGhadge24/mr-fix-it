import { LocateFixed, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { reverseGeocode, type ReverseGeocodedLocation } from "../lib/location";

type Coordinates = { latitude: number; longitude: number };

export function AddressLocationPicker({
  value,
  onSelect,
}: {
  value: Coordinates | null;
  onSelect: (location: ReverseGeocodedLocation) => void;
}) {
  const [mapPoint, setMapPoint] = useState<Coordinates | null>(null);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const locate = () => {
    setMessage("");
    if (!navigator.geolocation) {
      setMessage("Location is unavailable in this browser. You can enter the address manually.");
      return;
    }

    setIsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const point = { latitude: coords.latitude, longitude: coords.longitude };
        setMapPoint(null);
        onSelect({ ...point, addressText: "", locality: "", city: "" });
        try {
          onSelect(await reverseGeocode(point.latitude, point.longitude));
          setMessage("Address found. Review the pin and address before saving.");
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "The address could not be looked up. Enter it manually.");
        } finally {
          setIsLoading(false);
        }
      },
      (error) => {
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access or enter the address manually."
            : "Your location could not be read. Check your device settings or enter the address manually.",
        );
        setIsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const useMapPoint = async () => {
    if (!mapPoint) return;
    setIsLoading(true);
    setMessage("");
    onSelect({ ...mapPoint, addressText: "", locality: "", city: "" });
    try {
      onSelect(await reverseGeocode(mapPoint.latitude, mapPoint.longitude));
      setMapPoint(null);
      setMessage("Address found. Review the pin and address before saving.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The address could not be looked up. Enter it manually.");
    } finally {
      setIsLoading(false);
    }
  };

  const center: [number, number] | null = value
    ? [value.latitude, value.longitude]
    : mapPoint
      ? [mapPoint.latitude, mapPoint.longitude]
      : null;
  const pin = mapPoint ?? value;

  return (
    <div className="address-location-picker">
      <button type="button" className="button button-outline" onClick={locate} disabled={isLoading}>
        <LocateFixed size={16} aria-hidden="true" />
        {isLoading ? "Finding your location…" : "Use my location"}
      </button>
      <small className="geocoding-attribution">Choosing a location shares its coordinates with OpenStreetMap for address lookup.</small>
      {message && <p className="form-message" role="status">{message}</p>}
      {center ? (
        <>
          <div className="address-location-map">
            <MapContainer center={center} zoom={16} scrollWheelZoom={false}>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapCenter center={center} />
              <MapPointPicker onPick={setMapPoint} />
              {pin && (
                <CircleMarker
                  center={[pin.latitude, pin.longitude]}
                  radius={8}
                  pathOptions={{ color: "#28352f", fillColor: "#b34230", fillOpacity: 0.9, weight: 2 }}
                />
              )}
            </MapContainer>
          </div>
          <p className="address-map-hint"><MapPin size={14} aria-hidden="true" /> Click the map to adjust the exact pin.</p>
          {mapPoint && (
            <button type="button" className="button button-outline" onClick={() => void useMapPoint()} disabled={isLoading}>
              Use this map point
            </button>
          )}
          <small className="geocoding-attribution">Address lookup by OpenStreetMap Nominatim.</small>
        </>
      ) : (
        <p className="address-map-placeholder">Use your location to show the map and select an exact service address.</p>
      )}
    </div>
  );
}

function MapCenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 16);
  }, [center[0], center[1], map]);
  return null;
}

function MapPointPicker({ onPick }: { onPick: (point: Coordinates) => void }) {
  useMapEvents({
    click({ latlng }) {
      onPick({ latitude: latlng.lat, longitude: latlng.lng });
    },
  });
  return null;
}
