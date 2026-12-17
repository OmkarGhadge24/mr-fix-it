import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, MapPin, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { EmptyState, ErrorState, LoadingState, Notice } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiRequest, type Address, type Booking, type Category, type ListResponse } from "../lib/api";
import { formatDateTime } from "../lib/format";
import { AddressLocationPicker } from "../components/AddressLocationPicker";
import { serviceImageUrl } from "../lib/serviceImages";
import type { ReverseGeocodedLocation } from "../lib/location";

const addressSchema = z.object({
  label: z.string().trim().min(1, "Give this address a short label.").max(40),
  addressText: z.string().trim().min(5, "Enter the service address.").max(300),
  locality: z.string().trim().min(1, "Enter the locality.").max(100),
  city: z.string().trim().min(1, "Enter the city.").max(100),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  isDefault: z.boolean(),
}).refine((value) => (value.latitude === undefined) === (value.longitude === undefined), {
  message: "Latitude and longitude must be supplied together.",
});

type AddressValues = z.infer<typeof addressSchema>;

export function CustomerHomePage() {
  const { data: session } = useAuth();
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiRequest<Category[]>("/categories"),
  });
  const bookingsQuery = useQuery({
    queryKey: ["bookings"],
    queryFn: () => apiRequest<ListResponse<Booking>>("/bookings/me?page=1&pageSize=8"),
    enabled: session?.user.role === "CUSTOMER",
  });
  const bookings = bookingsQuery.data?.data ?? [];
  const active = bookings.filter((booking) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(booking.status));

  return (
    <div className="dashboard-content">
      <div className="dashboard-heading">
        <div><span className="section-mark">CUSTOMER / WORKSPACE</span><h1>Good to see you, {session?.user.name.split(" ")[0]}.</h1><p>Keep your repair requests and service addresses in one place.</p></div>
        <Link className="button button-primary" to="/search">Find a technician <ArrowRight size={16} /></Link>
      </div>
      <section className="dashboard-section customer-catalog-section">
        <div className="section-heading-row">
          <div><span className="section-mark">SERVICE INDEX</span><h2>Services available to you</h2></div>
          <Link to="/search">Browse all listings <ArrowRight size={15} /></Link>
        </div>
        {categoriesQuery.isLoading ? <LoadingState label="Loading available services" /> : categoriesQuery.isError ? (
          <ErrorState message={categoriesQuery.error.message} onRetry={() => void categoriesQuery.refetch()} />
        ) : categoriesQuery.data && categoriesQuery.data.length > 0 ? (
          <div className="customer-service-groups">
            {categoriesQuery.data.map((category) => (
              <section key={category.id} className="customer-service-group" aria-labelledby={`customer-category-${category.id}`}>
                <h3 id={`customer-category-${category.id}`}>{category.name}</h3>
                <div className="customer-service-grid">
                  {category.subcategories.map((service) => {
                    const imageUrl = serviceImageUrl(service.slug);
                    const params = new URLSearchParams({ categoryId: category.id, subcategoryId: service.id });
                    return (
                      <Link key={service.id} className="customer-service-card" to={`/search?${params}`}>
                        <span className="customer-service-image">
                          {imageUrl ? <img src={imageUrl} alt="" width={120} height={96} loading="lazy" /> : <Wrench size={28} aria-hidden="true" />}
                        </span>
                        <span className="customer-service-card-copy">
                          <strong>{service.name}</strong>
                          <small>Find a local professional <ArrowRight size={13} aria-hidden="true" /></small>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : <EmptyState title="No services are available yet." />}
      </section>
      {bookingsQuery.isLoading ? <LoadingState label="Loading your bookings" /> : bookingsQuery.isError ? <ErrorState message={bookingsQuery.error.message} onRetry={() => void bookingsQuery.refetch()} /> : (
        <>
          <div className="dashboard-summary">
            <div><span>Open requests</span><strong>{active.length}</strong><small>Based on your latest bookings</small></div>
            <div><span>All bookings loaded</span><strong>{bookingsQuery.data?.meta.total ?? 0}</strong><small>See your full history in My bookings</small></div>
            <div className="summary-action"><span>Next step</span><Link to="/customer/addresses">Manage service addresses <ArrowRight size={15} /></Link><small>Addresses are private to your account.</small></div>
          </div>
          <section className="dashboard-section">
            <div className="section-heading-row"><div><span className="section-mark">RECENT ACTIVITY</span><h2>Your latest requests</h2></div><Link to="/customer/bookings">All bookings <ArrowRight size={15} /></Link></div>
            {bookings.length === 0 ? <EmptyState title="No repair requests yet."><p>Search local listings to compare technicians before you request a booking.</p><Link className="button button-outline" to="/search">Find a technician</Link></EmptyState> : (
              <div className="booking-list">
                {bookings.slice(0, 5).map((booking) => <BookingSummary key={booking.id} booking={booking} base="/customer/bookings" />)}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function BookingSummary({ booking, base }: { booking: Booking; base: string }) {
  return (
    <article className="booking-summary-row">
      <div className="booking-service-mark">{booking.subcategory.name.slice(0, 1)}</div>
      <div className="booking-summary-main"><strong>{booking.subcategory.name}</strong><span>{booking.technician.businessName}</span><small>{booking.locality}, {booking.city} · {formatDateTime(booking.preferredAt)}</small></div>
      <span className={`status-tag status-${booking.status.toLowerCase()}`}>{booking.status.replaceAll("_", " ")}</span>
      <Link to={`${base}/${booking.id}`} className="button button-text">Open <ArrowRight size={15} /></Link>
    </article>
  );
}

export function CustomerBookingsPage() {
  const query = useQuery({
    queryKey: ["bookings"],
    queryFn: () => apiRequest<ListResponse<Booking>>("/bookings/me?page=1&pageSize=50"),
  });
  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading booking history" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  if (!query.data) return <div className="dashboard-content"><LoadingState label="Loading booking history" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">BOOKING HISTORY</span><h1>My bookings.</h1><p>Requests, estimates and final charges remain separate records.</p></div><Link className="button button-primary" to="/search">Find a repair professional</Link></div>
      {query.data.data.length === 0 ? <EmptyState title="Your booking history is empty." /> : (
        <div className="booking-list">{query.data.data.map((booking) => <BookingSummary key={booking.id} booking={booking} base="/customer/bookings" />)}</div>
      )}
    </div>
  );
}

export function CustomerAddressesPage() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Address | null>(null);
  const [locationPoint, setLocationPoint] = useState<{ latitude: number; longitude: number } | null>(null);
  const query = useQuery({
    queryKey: ["addresses"],
    queryFn: () => apiRequest<Address[]>("/customers/me/addresses"),
  });
  const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: { label: "", addressText: "", locality: "", city: "", isDefault: false },
  });
  const save = useMutation({
    mutationFn: (values: AddressValues) => apiRequest<Address>(
      editing ? `/customers/me/addresses/${editing.id}` : "/customers/me/addresses",
      { method: editing ? "PATCH" : "POST", body: values },
    ),
    onSuccess: async () => {
      reset();
      setEditing(null);
      setLocationPoint(null);
      await queryClient.invalidateQueries({ queryKey: ["addresses"] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/customers/me/addresses/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["addresses"] }),
  });
  const beginEdit = (address: Address) => {
    setEditing(address);
    setLocationPoint(
      address.latitude !== null && address.longitude !== null
        ? { latitude: address.latitude, longitude: address.longitude }
        : null,
    );
    reset({
      label: address.label,
      addressText: address.addressText,
      locality: address.locality,
      city: address.city,
      latitude: address.latitude ?? undefined,
      longitude: address.longitude ?? undefined,
      isDefault: address.isDefault,
    });
  };
  const applyLocation = (location: ReverseGeocodedLocation) => {
    setLocationPoint({ latitude: location.latitude, longitude: location.longitude });
    setValue("latitude", location.latitude, { shouldValidate: true });
    setValue("longitude", location.longitude, { shouldValidate: true });
    if (location.addressText) setValue("addressText", location.addressText, { shouldValidate: true });
    if (location.locality) setValue("locality", location.locality, { shouldValidate: true });
    if (location.city) setValue("city", location.city, { shouldValidate: true });
  };

  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading saved addresses" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  if (!query.data) return <div className="dashboard-content"><LoadingState label="Loading saved addresses" /></div>;

  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">PRIVATE ACCOUNT DATA</span><h1>Service addresses.</h1><p>Your exact address is shared only with the technician on a booking.</p></div></div>
      {(
        <div className="customer-address-layout">
          <section className="dashboard-section">
            <h2>{editing ? "Edit this address" : "Add a service address"}</h2>
            <form className="stacked-form" onSubmit={handleSubmit((values) => save.mutate(values))} noValidate>
              <label><span className="field-label">Address label</span><input className="pattern-input" placeholder="Home, shop, etc." {...register("label")} />{errors.label && <span className="field-error">{errors.label.message}</span>}</label>
              <label><span className="field-label">Full address</span><textarea rows={3} className="pattern-input" {...register("addressText")} />{errors.addressText && <span className="field-error">{errors.addressText.message}</span>}</label>
              <div className="form-grid-two">
                <label><span className="field-label">Locality</span><input className="pattern-input" {...register("locality")} />{errors.locality && <span className="field-error">{errors.locality.message}</span>}</label>
                <label><span className="field-label">City</span><input className="pattern-input" {...register("city")} />{errors.city && <span className="field-error">{errors.city.message}</span>}</label>
              </div>
              <AddressLocationPicker value={locationPoint} onSelect={applyLocation} />
              <label className="checkbox-line"><input type="checkbox" {...register("isDefault")} /> Set as my default service address</label>
              {save.isError && <Notice tone="warning">{save.error instanceof ApiError ? save.error.message : "The address could not be saved."}</Notice>}
              <div className="form-actions"><button type="submit" className="button button-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : editing ? "Save changes" : "Add address"} <Plus size={16} /></button>{editing && <button type="button" className="button button-text" onClick={() => { setEditing(null); setLocationPoint(null); reset(); }}>Cancel edit</button>}</div>
            </form>
          </section>
          <section className="dashboard-section">
            <div className="section-heading-row"><h2>Saved locations</h2><span>{query.data.length} ADDRESSES</span></div>
            {query.data.length === 0 ? <EmptyState title="No service address saved." /> : <div className="address-list">{query.data.map((address) => (
              <article className="address-entry" key={address.id}>
                <MapPin size={19} aria-hidden="true" />
                <div><strong>{address.label}{address.isDefault && <span className="default-label">DEFAULT</span>}</strong><p>{address.addressText}</p><small>{address.locality}, {address.city}</small></div>
                <div className="address-actions"><button className="icon-button" aria-label={`Edit ${address.label}`} onClick={() => beginEdit(address)}><Pencil size={16} /></button><button className="icon-button" aria-label={`Delete ${address.label}`} onClick={() => remove.mutate(address.id)} disabled={remove.isPending}><Trash2 size={16} /></button></div>
              </article>
            ))}</div>}
          </section>
        </div>
      )}
    </div>
  );
}

export function CustomerProfilePage() {
  const { data: session } = useAuth();
  const queryClient = useQueryClient();
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().max(30).optional(),
  });
  const { register, handleSubmit, reset } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: session?.user.name ?? "", phone: session?.user.phone ?? "" },
  });
  useEffect(() => {
    if (session) reset({ name: session.user.name, phone: session.user.phone ?? "" });
  }, [session, reset]);
  const update = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => apiRequest("/customers/me", {
      method: "PATCH",
      body: { ...values, phone: values.phone || null },
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth"] }),
  });
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">ACCOUNT DETAILS</span><h1>My profile.</h1><p>Update how technicians can identify you after you request a booking.</p></div></div>
      <section className="dashboard-section compact-form-section">
        <form className="stacked-form" onSubmit={handleSubmit((values) => update.mutate(values))}>
          <label><span className="field-label">Name</span><input className="pattern-input" {...register("name")} /></label>
          <label><span className="field-label">Email</span><input className="pattern-input" value={session?.user.email ?? ""} readOnly aria-readonly="true" /></label>
          <label><span className="field-label">Phone</span><input className="pattern-input" type="tel" {...register("phone")} /></label>
          {update.isSuccess && <Notice tone="success">Profile saved.</Notice>}
          {update.isError && <Notice tone="warning">{update.error.message}</Notice>}
          <button type="submit" className="button button-primary" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save profile"} <ArrowRight size={16} /></button>
        </form>
      </section>
    </div>
  );
}
