import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { divIcon, type LatLngTuple } from "leaflet";
import { LocateFixed, MapPin, SlidersHorizontal } from "lucide-react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { useEffect, useMemo, useState, type ChangeEventHandler } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { ErrorState, EmptyState, LoadingState } from "../components/Feedback";
import { SiteHeader } from "../components/SiteHeader";
import { TechnicianCard } from "../components/TechnicianCard";
import { apiRequest, type Category, type ListResponse, type TechnicianResult } from "../lib/api";
import { distanceKmBetween, forwardGeocode, reverseGeocode } from "../lib/location";

const filtersSchema = z.object({
  categoryId: z.string().min(1, "Choose a service category."),
  subcategoryId: z.string().optional(),
  locality: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  radiusKm: z.number().min(1).max(100),
  minRating: z.number().min(0).max(5),
  availability: z.enum(["any", "scheduled"]),
  sort: z.enum(["distance", "rating", "experience"]),
}).refine(
  (value) => Boolean(value.locality || value.city || (value.lat !== undefined && value.lng !== undefined)),
  { message: "Enter a locality or use your current location.", path: ["locality"] },
);

type Filters = z.infer<typeof filtersSchema>;
type SearchResults = ListResponse<TechnicianResult> & { localityFallback: boolean };

const createPinIcon = (color: string) =>
  divIcon({
    className: "map-pin-icon",
    html: `<svg aria-hidden="true" width="28" height="38" viewBox="0 0 28 38"><path d="M14 37S1 21 1 14a13 13 0 1 1 26 0c0 7-13 23-13 23Z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="4" fill="#fff"/></svg>`,
    iconSize: [28, 38],
    iconAnchor: [14, 37],
    popupAnchor: [0, -35],
  });

const customerLocationIcon = createPinIcon("#2875d0");
const technicianLocationIcon = createPinIcon("#b34230");

function SearchMapViewport({ points }: { points: LatLngTuple[] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 13);
      return;
    }
    map.fitBounds(points, { padding: [28, 28], maxZoom: 13 });
  }, [map, points]);

  return null;
}

function SearchMap({
  technicians,
  fallback,
  fallbackLabel,
}: {
  technicians: TechnicianResult[];
  fallback: [number, number] | null;
  fallbackLabel: string;
}) {
  const locations = useMemo(
    () => technicians.flatMap((technician) =>
      technician.approximateLocations.map((location) => ({ technician, location })),
    ),
    [technicians],
  );
  const points = useMemo(
    () => [
      ...(fallback ? [fallback] : []),
      ...locations.map(({ location }) => [location.lat, location.lng] as LatLngTuple),
    ],
    [fallback?.[0], fallback?.[1], locations],
  );
  const center: LatLngTuple = points[0] ?? [0, 0];

  if (locations.length === 0 && !fallback) {
    return (
      <div className="map-empty">
        <MapPin size={22} aria-hidden="true" />
        <strong>Map pins appear with location coordinates</strong>
        <span>Manual locality search still works without browser location.</span>
      </div>
    );
  }

  return (
    <MapContainer center={center} zoom={11} scrollWheelZoom={false} className="search-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <SearchMapViewport points={points} />
      {fallback && (
        <Marker
          position={fallback}
          icon={customerLocationIcon}
          title={fallbackLabel}
          alt={fallbackLabel}
          zIndexOffset={1000}
        >
          <Popup>
            <strong>{fallbackLabel}</strong>
            <br />
            Distances are estimated from this point.
          </Popup>
        </Marker>
      )}
      {locations.map(({ technician, location }, index) => (
        <Marker
          key={`${technician.id}-${index}`}
          position={[location.lat, location.lng]}
          icon={technicianLocationIcon}
          title={`${technician.businessName} service area`}
          alt={`${technician.businessName} approximate service area`}
        >
          <Popup>
            <strong>{technician.businessName}</strong>
            <br />
            {technician.serviceLocalities.join(" · ")}
            <br />
            {fallback && technician.distanceKm !== null
              ? `About ${technician.distanceKm} km from your selected location`
              : "Approximate service-area location"}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [geoMessage, setGeoMessage] = useState("");
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiRequest<Category[]>("/categories"),
  });
  const categories = categoriesQuery.data ?? [];
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Filters>({
    resolver: zodResolver(filtersSchema),
    defaultValues: {
      categoryId: searchParams.get("categoryId") ?? "",
      subcategoryId: searchParams.get("subcategoryId") ?? "",
      locality: searchParams.get("locality") ?? "",
      city: searchParams.get("city") ?? "",
      lat: searchParams.has("lat") ? Number(searchParams.get("lat")) : undefined,
      lng: searchParams.has("lng") ? Number(searchParams.get("lng")) : undefined,
      radiusKm: Number(searchParams.get("radiusKm") ?? 25),
      minRating: Number(searchParams.get("minRating") ?? 0),
      availability: (searchParams.get("availability") as "any" | "scheduled") ?? "any",
      sort: (searchParams.get("sort") as Filters["sort"]) ?? "distance",
    },
  });
  const values = useWatch({ control });
  const [locationLabel, setLocationLabel] = useState("Your location");
  const categoryField = register("categoryId");
  const subcategoryField = register("subcategoryId");
  const localityField = register("locality");
  const cityField = register("city");
  const clearCoordinates = () => {
    if (values.lat === undefined && values.lng === undefined) return;
    setValue("lat", undefined, { shouldValidate: true });
    setValue("lng", undefined, { shouldValidate: true });
    setLocationLabel("Approximate search area");
  };
  const updateManualLocation: ChangeEventHandler<HTMLInputElement> = (event) => {
    const field = event.currentTarget.name === "city" ? cityField : localityField;
    void field.onChange(event);
    clearCoordinates();
  };
  const hasLocation = Boolean(
    values.lat !== undefined && values.lng !== undefined || values.locality || values.city,
  );
  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== "" && value !== "any") params.set(key, String(value));
    });
    params.set("page", "1");
    params.set("pageSize", "24");
    return params.toString();
  }, [values]);
  const resultsQuery = useQuery({
    queryKey: ["technician-search", queryString],
    queryFn: async (): Promise<SearchResults> => {
      const results = await apiRequest<ListResponse<TechnicianResult>>(`/technicians/search?${queryString}`);
      if (results.meta.total > 0 || !values.locality?.trim() || !values.city?.trim()) {
        return { ...results, localityFallback: false };
      }

      const cityParams = new URLSearchParams(queryString);
      cityParams.delete("locality");
      cityParams.delete("lat");
      cityParams.delete("lng");
      const cityResults = await apiRequest<ListResponse<TechnicianResult>>(`/technicians/search?${cityParams}`);
      return { ...cityResults, localityFallback: cityResults.meta.total > 0 };
    },
    enabled: Boolean(values.categoryId && hasLocation),
    retry: false,
  });
  const fallback =
    values.lat !== undefined && values.lng !== undefined
      ? ([values.lat, values.lng] as [number, number])
      : null;
  const technicians = useMemo(() => {
    const listings = resultsQuery.data?.data ?? [];
    if (!resultsQuery.data?.localityFallback || !fallback) return listings;

    const withDistances = listings.map((technician) => {
      const distances = technician.approximateLocations.map((location) =>
        distanceKmBetween(fallback[0], fallback[1], location.lat, location.lng),
      );
      const nearest = distances.length > 0 ? Math.min(...distances) : null;
      return { ...technician, distanceKm: nearest === null ? null : Number(nearest.toFixed(1)) };
    });
    if (values.sort === "distance") {
      withDistances.sort((left, right) =>
        (left.distanceKm ?? Number.POSITIVE_INFINITY) - (right.distanceKm ?? Number.POSITIVE_INFINITY),
      );
    }
    return withDistances;
  }, [resultsQuery.data, values.lat, values.lng, values.sort]);
  const selectedCategory = categories.find((category) => category.id === values.categoryId);

  const onSearch = async (filters: Filters) => {
    let searchFilters = { ...filters };
    if (searchFilters.lat === undefined && searchFilters.lng === undefined) {
      try {
        const point = await forwardGeocode(searchFilters.locality ?? "", searchFilters.city ?? "");
        searchFilters = { ...searchFilters, lat: point.latitude, lng: point.longitude };
        setValue("lat", point.latitude, { shouldValidate: true });
        setValue("lng", point.longitude, { shouldValidate: true });
        setLocationLabel(searchFilters.locality ? "Approximate locality location" : "Approximate city location");
        setGeoMessage("The blue pin marks an approximate point for the location you entered.");
      } catch (error: unknown) {
        setGeoMessage(
          error instanceof Error
            ? `${error.message} Searching by the entered locality and city.`
            : "Could not place a map pin. Searching by the entered locality and city.",
        );
      }
    }
    const params = new URLSearchParams();
    Object.entries(searchFilters).forEach(([key, value]) => {
      if (value !== undefined && value !== "") params.set(key, String(value));
    });
    setSearchParams(params);
  };

  const useCurrentLocation = () => {
    setGeoMessage("");
    setLocationLabel("Your current location");
    if (!navigator.geolocation) {
      setGeoMessage("Location is unavailable in this browser. Enter a locality instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setValue("lat", coords.latitude, { shouldValidate: true });
        setValue("lng", coords.longitude, { shouldValidate: true });
        setGeoMessage("Looking up your locality and city…");
        void reverseGeocode(coords.latitude, coords.longitude).then((location) => {
          if (location.locality) setValue("locality", location.locality, { shouldValidate: true });
          if (location.city) setValue("city", location.city, { shouldValidate: true });
          setGeoMessage(
            location.locality && location.city
              ? "Your location was found and the locality and city were filled in."
              : "Coordinates found. Review or enter your locality and city before searching.",
          );
        }).catch((error: unknown) => {
          setGeoMessage(error instanceof Error ? error.message : "The address could not be looked up. Enter your locality manually.");
        });
      },
      () => setGeoMessage("Location permission was not available. Enter your locality to search manually."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  return (
    <div className="public-site">
      <SiteHeader />
      <main id="main-content" className="search-page">
        <div className="page-heading">
          <div>
            <span className="section-mark">LOCAL SERVICE INDEX</span>
            <h1>Find a repair professional.</h1>
            <p>Match a service to a locality, then compare the listings that cover it.</p>
          </div>
          <span className="pattern-stamp">A—01<br />MATCH</span>
        </div>
        {categoriesQuery.isLoading && <LoadingState label="Loading repair categories" />}
        {categoriesQuery.isError && (
          <ErrorState
            message={categoriesQuery.error.message}
            onRetry={() => void categoriesQuery.refetch()}
          />
        )}
        <form className="filter-sheet" onSubmit={handleSubmit(onSearch)} noValidate>
          <div className="filter-main-row">
            <label>
              <span className="field-label">Service category</span>
              <select
                className="pattern-input"
                {...categoryField}
                value={values.categoryId ?? ""}
                onChange={(event) => {
                  void categoryField.onChange(event);
                  setValue("subcategoryId", "", { shouldValidate: true });
                }}
                disabled={!categoriesQuery.data}
              >
                <option value="">Choose a category</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label>
              <span className="field-label">Repair type</span>
              <select
                className="pattern-input"
                {...subcategoryField}
                value={values.subcategoryId ?? ""}
                disabled={!selectedCategory}
              >
                <option value="">Any service</option>
                {selectedCategory?.subcategories.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
              </select>
            </label>
            <label>
              <span className="field-label">Locality</span>
              <input className="pattern-input" placeholder="Enter locality" {...localityField} onChange={updateManualLocation} />
            </label>
            <label>
              <span className="field-label">City</span>
              <input className="pattern-input" placeholder="Enter city" {...cityField} onChange={updateManualLocation} />
            </label>
          </div>
          <div className="filter-options-row">
            <label><span className="field-label">Search radius</span><select className="pattern-input" {...register("radiusKm", { valueAsNumber: true })}><option value={10}>Within 10 km</option><option value={25}>Within 25 km</option><option value={50}>Within 50 km</option><option value={100}>Within 100 km</option></select></label>
            <label><span className="field-label">Minimum rating</span><select className="pattern-input" {...register("minRating", { valueAsNumber: true })}><option value={0}>Any rating</option><option value={3}>3 stars and up</option><option value={4}>4 stars and up</option></select></label>
            <label><span className="field-label">Availability</span><select className="pattern-input" {...register("availability")}><option value="any">Any listing</option><option value="scheduled">Weekly hours listed</option></select></label>
            <label><span className="field-label">Sort by</span><select className="pattern-input" {...register("sort")}><option value="distance">Approx. distance</option><option value="rating">Review rating (low to high)</option><option value="experience">Experience (low to high)</option></select></label>
            <button type="button" className="button button-outline location-filter" onClick={useCurrentLocation}><LocateFixed size={16} aria-hidden="true" /> Use my location</button>
            <button type="submit" className="button button-primary" disabled={isSubmitting}><SlidersHorizontal size={16} aria-hidden="true" /> Apply filters</button>
          </div>
          {(errors.categoryId || errors.locality) && <p className="field-error" role="alert">{errors.categoryId?.message ?? errors.locality?.message}</p>}
          {geoMessage && <p className="form-message" role="status">{geoMessage}</p>}
          <p className="privacy-line">Applying a manual location or using GPS sends the locality, city, or coordinates to OpenStreetMap for map lookup.</p>
        </form>

        <div className="search-results-heading">
          <div>
            <h2>{resultsQuery.data
              ? `${resultsQuery.data.meta.total} matching ${resultsQuery.data.meta.total === 1 ? "listing" : "listings"}`
              : "Technician listings"}</h2>
            <p>Approximate distances indicate service coverage, not travel time.</p>
          </div>
          <span className="results-count">{resultsQuery.data?.meta.total ?? 0} FOUND</span>
        </div>

        {resultsQuery.data?.localityFallback && (
          <p className="location-fallback-message" role="status">
            No listings matched {values.locality}; showing providers covering {values.city} instead.
          </p>
        )}

        {!values.categoryId || !hasLocation ? (
          <EmptyState title="Choose a service and location to see listings.">
            <p>Select a service category, then enter a city or locality, or choose Use my location. Results need both.</p>
          </EmptyState>
        ) : resultsQuery.isLoading ? (
          <LoadingState label="Matching services and coverage" />
        ) : resultsQuery.isError ? (
          <ErrorState message={resultsQuery.error.message} onRetry={() => void resultsQuery.refetch()} />
        ) : technicians.length === 0 ? (
          <EmptyState title="No listings match this search yet.">
            <p>Sample listings cover Mumbai, Navi Mumbai, Thane, Pune, Bengaluru, Delhi, and Hyderabad. Try one of those cities or a nearby locality.</p>
          </EmptyState>
        ) : (
          <div className="results-layout">
            <div className="technician-list">
              {technicians.map((technician) => <TechnicianCard key={technician.id} technician={technician} />)}
            </div>
            <aside className="results-map-panel">
              <div className="map-panel-heading"><span>APPROXIMATE COVERAGE</span><span>{technicians.length} IN VIEW</span></div>
              <SearchMap technicians={technicians} fallback={fallback} fallbackLabel={locationLabel} />
              <div className="map-legend" aria-label="Map legend">
                <span><i className="map-legend-swatch map-legend-customer" />Your location</span>
                <span><i className="map-legend-swatch map-legend-technician" />Technician service area</span>
              </div>
              <p>Blue marks your selected or approximate searched location. Red marks service coverage, not live technician tracking; distances are estimates, not travel times.</p>
            </aside>
          </div>
        )}
      </main>
      <footer className="site-footer"><span>Mr Fix It / Local service discovery</span><span>Customers pay technicians directly.</span></footer>
    </div>
  );
}
