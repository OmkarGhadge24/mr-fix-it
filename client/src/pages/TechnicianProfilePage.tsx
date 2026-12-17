import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarClock, Phone, Star } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { ErrorState, EmptyState, LoadingState, Notice } from "../components/Feedback";
import { SiteHeader } from "../components/SiteHeader";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiRequest, type Address, type ListResponse, type TechnicianProfile } from "../lib/api";
import { formatDate } from "../lib/format";

const bookingSchema = z.object({
  subcategoryId: z.string().min(1, "Choose a service."),
  addressId: z.string().min(1, "Choose a saved service address."),
  issueDescription: z.string().trim().min(20, "Describe the repair in at least 20 characters.").max(2000),
  preferredAt: z.string().min(1, "Choose a preferred date and time."),
});

type BookingValues = z.infer<typeof bookingSchema>;

export function TechnicianProfilePage() {
  const { technicianId = "" } = useParams();
  const { data: session } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [bookError, setBookError] = useState("");
  const profileQuery = useQuery({
    queryKey: ["technician", technicianId],
    queryFn: () => apiRequest<TechnicianProfile>(`/technicians/${technicianId}`),
    enabled: Boolean(technicianId),
  });
  const reviewsQuery = useQuery({
    queryKey: ["technician-reviews", technicianId],
    queryFn: () => apiRequest<ListResponse<{
      id: string;
      rating: number;
      reviewText: string | null;
      createdAt: string;
      customer: { name: string };
    }>>(`/technicians/${technicianId}/reviews`),
    enabled: Boolean(technicianId),
  });
  const addressQuery = useQuery({
    queryKey: ["addresses"],
    queryFn: () => apiRequest<Address[]>("/customers/me/addresses"),
    enabled: session?.user.role === "CUSTOMER",
  });
  const { register, handleSubmit, formState: { errors }, reset } = useForm<BookingValues>({
    resolver: zodResolver(bookingSchema),
  });
  const bookingMutation = useMutation({
    mutationFn: (values: BookingValues) => apiRequest("/bookings", {
      method: "POST",
      body: {
        technicianId,
        ...values,
        preferredAt: new Date(values.preferredAt).toISOString(),
      },
    }),
    onSuccess: async () => {
      setBookError("");
      reset();
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      navigate("/customer/bookings");
    },
    onError: (error) => setBookError(error instanceof ApiError ? error.message : "Booking could not be submitted."),
  });

  if (profileQuery.isLoading) return <div className="public-site"><SiteHeader /><main id="main-content" className="content-page"><LoadingState label="Loading technician profile" /></main></div>;
  if (profileQuery.isError || !profileQuery.data) {
    return <div className="public-site"><SiteHeader /><main id="main-content" className="content-page"><ErrorState message={profileQuery.error?.message ?? "This profile is not available."} /><Link className="button button-outline" to="/search">Back to search</Link></main></div>;
  }

  const profile = profileQuery.data;
  const user = session?.user;
  const canBook = user?.role === "CUSTOMER";
  const canCall = Boolean(profile.publicPhone);

  return (
    <div className="public-site">
      <SiteHeader />
      <main id="main-content" className="content-page profile-page">
        <Link to="/search" className="back-link"><ArrowLeft size={15} /> Back to local listings</Link>
        <section className="profile-sheet">
          <div className="profile-heading">
            <div className="profile-avatar" aria-hidden="true">{profile.businessName.slice(0, 1)}</div>
            <div>
              <span className="section-mark">PUBLIC TECHNICIAN LISTING</span>
              <h1>{profile.businessName}</h1>
              <p>{profile.contactName}</p>
            </div>
            <span className="listing-status">LISTED</span>
          </div>
          <p className="profile-description">{profile.description}</p>
          <div className="profile-facts">
            <span>{profile.experienceYears} years' experience</span>
            <span><Star size={16} aria-hidden="true" /> {profile.rating === null ? "No reviews yet" : `${profile.rating} from ${profile.reviewCount} reviews`}</span>
            <span><CalendarClock size={16} aria-hidden="true" /> {profile.availability.length ? "Weekly hours listed" : "No weekly hours listed"}</span>
          </div>
          <div className="profile-detail-columns">
            <section>
              <h2>Services listed</h2>
              <ul className="profile-service-list">
                {profile.services.map((service) => (
                  <li key={service.id}><span>{service.categoryName}</span><strong>{service.name}</strong>{service.startingPrice !== null && <small>From {service.startingPrice}</small>}</li>
                ))}
              </ul>
            </section>
            <section>
              <h2>Service areas</h2>
              <ul className="plain-list">{profile.serviceAreas.map((area) => <li key={`${area.locality}-${area.city}`}>{area.locality}, {area.city}</li>)}</ul>
              {profile.availability.length > 0 && (
                <>
                  <h2>Weekly availability</h2>
                  <ul className="plain-list availability-list">
                    {profile.availability.map((slot) => <li key={`${slot.dayOfWeek}-${slot.startTime}`}>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][slot.dayOfWeek]} <span>{slot.startTime} - {slot.endTime} UTC</span></li>)}
                  </ul>
                </>
              )}
            </section>
          </div>
          <div className="profile-actions">
            {canCall && <a className="button button-outline" href={`tel:${profile.publicPhone}`}><Phone size={16} /> Call this technician</a>}
            {!user && <Link className="button button-primary" to="/sign-in">Sign in to request a booking <ArrowRight size={16} /></Link>}
            {user?.role === "TECHNICIAN" && <Notice>Technician accounts cannot submit customer bookings.</Notice>}
            {user?.role === "ADMIN" && <Notice>Admin accounts cannot submit customer bookings.</Notice>}
          </div>
        </section>

        <section className="reviews-section">
          <div className="section-heading-row"><div><span className="section-mark">COMPLETED-BOOKING REVIEWS</span><h2>Customer reviews</h2></div><span>{profile.reviewCount} TOTAL</span></div>
          {reviewsQuery.isLoading ? <LoadingState label="Loading reviews" /> : reviewsQuery.isError ? <ErrorState message={reviewsQuery.error.message} /> : !reviewsQuery.data ? <LoadingState label="Loading reviews" /> : reviewsQuery.data.data.length === 0 ? <EmptyState title="No reviews have been submitted yet." /> : (
            <div className="review-list">
              {reviewsQuery.data.data.map((review) => <article key={review.id} className="review-entry"><div><strong>{review.customer.name}</strong><span><Star size={14} /> {review.rating} / 5</span></div><time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time><p>{review.reviewText || "No written comment."}</p></article>)}
            </div>
          )}
        </section>

        {canBook && (
          <section className="booking-form-section" id="request-booking">
            <span className="section-mark">CUSTOMER BOOKING REQUEST</span>
            <h2>Describe the repair.</h2>
            <p>Submitting this request does not process a payment. You and the technician arrange payment directly.</p>
            {addressQuery.isLoading ? <LoadingState label="Loading saved addresses" /> : addressQuery.isError ? <ErrorState message={addressQuery.error.message} /> : addressQuery.data?.length === 0 ? (
              <Notice tone="warning">Add a service address before requesting a booking. <Link to="/customer/addresses">Manage service addresses</Link>.</Notice>
            ) : (
              <form className="booking-form" onSubmit={handleSubmit((values) => bookingMutation.mutate(values))} noValidate>
                <label><span className="field-label">Repair service</span><select className="pattern-input" {...register("subcategoryId")}><option value="">Choose a listed service</option>{profile.services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select>{errors.subcategoryId && <span className="field-error">{errors.subcategoryId.message}</span>}</label>
                <label><span className="field-label">Service address</span><select className="pattern-input" {...register("addressId")}><option value="">Choose a saved address</option>{addressQuery.data?.map((address) => <option key={address.id} value={address.id}>{address.label} - {address.locality}, {address.city}</option>)}</select>{errors.addressId && <span className="field-error">{errors.addressId.message}</span>}</label>
                <p className="privacy-line">A matching city is enough to send a request even if the saved map pin is outside the usual radius. Mumbai, Navi Mumbai, and Thane count as one metro area. The technician must still accept the request, so keep the street address accurate.</p>
                <label><span className="field-label">Preferred date and time</span><input type="datetime-local" className="pattern-input" {...register("preferredAt")} />{errors.preferredAt && <span className="field-error">{errors.preferredAt.message}</span>}</label>
                <label><span className="field-label">Describe the issue</span><textarea rows={5} className="pattern-input" {...register("issueDescription")} />{errors.issueDescription && <span className="field-error">{errors.issueDescription.message}</span>}</label>
                {bookError && <div className="notice notice-error" role="alert">{bookError}</div>}
                <button type="submit" className="button button-primary" disabled={bookingMutation.isPending}>{bookingMutation.isPending ? "Sending request…" : "Submit booking request"} <ArrowRight size={16} /></button>
              </form>
            )}
          </section>
        )}
      </main>
      <footer className="site-footer"><span>Mr Fix It / Customer-selected local services</span><Link to="/search">Find another technician</Link></footer>
    </div>
  );
}
