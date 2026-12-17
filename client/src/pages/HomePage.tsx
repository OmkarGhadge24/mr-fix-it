import { zodResolver } from "@hookform/resolvers/zod";
import { gsap } from "gsap";
import { ArrowDownRight, ArrowRight, LocateFixed, MoveUpRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { SiteHeader } from "../components/SiteHeader";
import { ErrorState, LoadingState } from "../components/Feedback";
import { apiRequest, type Category } from "../lib/api";
import { reverseGeocode } from "../lib/location";
import { useQuery } from "@tanstack/react-query";

const searchSchema = z.object({
  categoryId: z.string().min(1, "Choose a repair category."),
  subcategoryId: z.string().optional(),
  locality: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
}).refine(
  (value) => Boolean(value.locality || value.city || (value.lat !== undefined && value.lng !== undefined)),
  { message: "Enter a locality or choose your current location.", path: ["locality"] },
);

type SearchValues = z.infer<typeof searchSchema>;

export function HomePage() {
  const navigate = useNavigate();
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
  } = useForm<SearchValues>({
    resolver: zodResolver(searchSchema),
    defaultValues: { categoryId: "", subcategoryId: "", locality: "", city: "" },
  });
  const categoryId = useWatch({ control, name: "categoryId" });
  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === categoryId),
    [categories, categoryId],
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const line = document.querySelector<SVGPathElement>(".pattern-stitch");
    if (media.matches || !line) return;
    const length = line.getTotalLength();
    gsap.fromTo(
      line,
      { strokeDasharray: length, strokeDashoffset: length },
      { strokeDashoffset: 0, duration: 1.15, ease: "power3.out", delay: 0.15 },
    );
    return () => gsap.killTweensOf(line);
  }, []);

  const onSearch = (values: SearchValues) => {
    const params = new URLSearchParams();
    params.set("categoryId", values.categoryId);
    if (values.subcategoryId) params.set("subcategoryId", values.subcategoryId);
    if (values.locality) params.set("locality", values.locality);
    if (values.city) params.set("city", values.city);
    if (values.lat !== undefined && values.lng !== undefined) {
      params.set("lat", String(values.lat));
      params.set("lng", String(values.lng));
    }
    navigate(`/search?${params.toString()}`);
  };

  const useCurrentLocation = () => {
    setGeoMessage("");
    if (!navigator.geolocation) {
      setGeoMessage("Location is unavailable in this browser. Enter your locality instead.");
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
      () => setGeoMessage("We could not access your location. Enter your locality to search manually."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  return (
    <div className="public-site">
      <SiteHeader />
      <main id="main-content">
        <section className="pattern-envelope" aria-labelledby="home-title">
          <div className="envelope-registration registration-top" aria-hidden="true">
            <span>MRF / SERVICE MATCH / 01</span><span>FIT TO YOUR LOCALITY</span>
          </div>
          <div className="envelope-content">
            <div className="envelope-copy">
              <h1 id="home-title">A better repair starts with the right fit.</h1>
              <p>Find independent repair professionals who serve your area. Compare their services, experience and real customer reviews before you choose.</p>
              <Link className="envelope-link" to="/search">
                Explore the service index <ArrowDownRight size={17} aria-hidden="true" />
              </Link>
              <div className="pattern-note">
                <span className="pattern-note-mark" aria-hidden="true">A</span>
                <p>Choose your repair and locality. The match is yours to make.</p>
              </div>
            </div>

            <form className="search-pattern" onSubmit={handleSubmit(onSearch)} noValidate>
              <div className="search-pattern-heading">
                <div>
                  <span className="pattern-label">SERVICE MATCH / WORKING INDEX</span>
                  <h2>What needs repair?</h2>
                </div>
                <span className="size-mark" aria-hidden="true">A—01</span>
              </div>

              {categoriesQuery.isLoading ? (
                <LoadingState label="Loading service categories" />
              ) : categoriesQuery.isError ? (
                <ErrorState message={categoriesQuery.error.message} onRetry={() => void categoriesQuery.refetch()} />
              ) : (
                <>
                  <label className="field-label" htmlFor="home-category">Choose a service family</label>
                  <select id="home-category" className="pattern-input" {...register("categoryId")}>
                    <option value="">Select a category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                  {errors.categoryId && <span className="field-error">{errors.categoryId.message}</span>}
                  {selectedCategory && (
                    <>
                      <label className="field-label" htmlFor="home-subcategory">Specific repair (optional)</label>
                      <select id="home-subcategory" className="pattern-input" {...register("subcategoryId")}>
                        <option value="">Any {selectedCategory.name.toLowerCase()} service</option>
                        {selectedCategory.subcategories.map((service) => (
                          <option key={service.id} value={service.id}>{service.name}</option>
                        ))}
                      </select>
                    </>
                  )}
                  <div className="location-fields">
                    <div className="location-field">
                      <label className="field-label" htmlFor="home-locality">Locality</label>
                      <input id="home-locality" className="pattern-input" placeholder="e.g. Sample locality" {...register("locality")} />
                    </div>
                    <div className="location-field">
                      <label className="field-label" htmlFor="home-city">City</label>
                      <input id="home-city" className="pattern-input" placeholder="Enter city" {...register("city")} />
                    </div>
                  </div>
                  {(errors.locality || errors.root) && <span className="field-error">{errors.locality?.message ?? errors.root?.message}</span>}
                  <button className="location-action" type="button" onClick={useCurrentLocation}>
                    <LocateFixed size={16} aria-hidden="true" /> Use my current location
                  </button>
                  {geoMessage && <p className="form-message" role="status">{geoMessage}</p>}
                  <button type="submit" className="button button-primary search-submit" disabled={isSubmitting || categories.length === 0}>
                    Find local technicians <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </>
              )}
              <p className="privacy-line">Location permission is optional. Choosing it shares your coordinates with OpenStreetMap for address lookup; your exact address is never shown in public results.</p>
            </form>
          </div>
          <svg className="pattern-outline" viewBox="0 0 1240 650" preserveAspectRatio="none" aria-hidden="true">
            <path className="pattern-guide" d="M20 110H1220M20 620H1220M840 20V630" />
            <path className="pattern-stitch" d="M868 60H1185V575H895V410H1090V245H868V60Z" />
            <circle className="pattern-cross" cx="840" cy="325" r="13" />
            <path className="pattern-guide" d="M828 325H852M840 313V337" />
          </svg>
          <div className="envelope-registration registration-bottom" aria-hidden="true">
            <span>MANUAL LOCALITY ENTRY ALWAYS AVAILABLE</span><span>NO ONLINE PAYMENT / NO AUTOMATIC ASSIGNMENT</span>
          </div>
        </section>

        <section className="service-index-section" aria-labelledby="service-index-title">
          <div className="section-lead">
            <span className="section-mark">INDEX / A—E</span>
            <h2 id="service-index-title">Choose the service, not a guess.</h2>
            <p>Browse five repair families. Each service list comes from the live platform catalog.</p>
          </div>
          {categoriesQuery.isLoading ? <LoadingState label="Loading the service index" /> : categoriesQuery.isError ? (
            <ErrorState message={categoriesQuery.error.message} onRetry={() => void categoriesQuery.refetch()} />
          ) : (
            <div className="service-list">
              {categories.map((category, index) => (
                <Link
                  className="service-index-row"
                  key={category.id}
                  to={`/search?${new URLSearchParams({ categoryId: category.id })}`}
                >
                  <span className="service-index-letter">{String.fromCharCode(65 + index)}</span>
                  <span className="service-index-name">{category.name}</span>
                  <span className="service-index-detail">{category.subcategories.map((service) => service.name).join(" / ")}</span>
                  <MoveUpRight size={19} aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="process-sheet" id="how-it-works" aria-labelledby="process-title">
          <div className="process-heading">
            <span className="section-mark">HOW THE REQUEST TAKES SHAPE</span>
            <h2 id="process-title">A simple route from repair to review.</h2>
          </div>
          <ol className="process-steps">
            <li><span className="step-number">01</span><div><h3>Choose your service</h3><p>Search by repair category and locality. Add a service address when you request a booking.</p></div></li>
            <li><span className="step-number">02</span><div><h3>Compare local listings</h3><p>Review services, experience, actual reviews and approximate distance before you call or request a visit.</p></div></li>
            <li><span className="step-number">03</span><div><h3>Agree directly</h3><p>The technician responds with an estimate. You and the technician coordinate the repair and any payment directly.</p></div></li>
          </ol>
        </section>

        <section className="technician-invite" aria-labelledby="technician-invite-title">
          <div className="invite-stamp" aria-hidden="true">OPEN<br />LISTING</div>
          <div>
            <span className="section-mark">FOR REPAIR PROFESSIONALS</span>
            <h2 id="technician-invite-title">Make your services easier to find.</h2>
            <p>Create a professional profile, choose the repairs you handle, set your service areas and manage customer requests in one place.</p>
          </div>
          <Link className="button button-paper" to="/register/technician">Create a technician profile <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>
      </main>
      <footer className="site-footer">
        <Link to="/" className="brand-lockup"><span className="brand-mark">MF</span><span>MR FIX IT</span></Link>
        <span>Local repair discovery and booking. Customers pay technicians directly.</span>
        <Link to="/search">Find a repair professional <ArrowRight size={15} aria-hidden="true" /></Link>
      </footer>
    </div>
  );
}
