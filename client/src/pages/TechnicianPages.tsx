import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, LocateFixed, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { EmptyState, ErrorState, LoadingState, Notice } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiRequest, type Booking, type Category, type ListResponse } from "../lib/api";
import { formatDateTime } from "../lib/format";

interface TechnicianWorkspaceProfile {
  id: string;
  businessName: string;
  description: string;
  experienceYears: number;
  publicPhone: boolean;
  serviceRadiusKm: number;
  listingStatus: "PENDING" | "APPROVED" | "REJECTED";
  verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  listingNote: string | null;
  services: Array<{ subcategoryId: string; subcategory: { id: string; name: string; category: { name: string } } }>;
  serviceAreas: Array<{ id: string; locality: string; city: string; radiusKm: number }>;
  availability: Array<{ id: string; dayOfWeek: number; startTime: string; endTime: string; isAvailable: boolean }>;
}

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function useTechnicianProfile() {
  return useQuery({
    queryKey: ["technician-profile"],
    queryFn: () => apiRequest<TechnicianWorkspaceProfile>("/technicians/me/profile"),
  });
}

export function TechnicianHomePage() {
  const { data: session } = useAuth();
  const profile = useTechnicianProfile();
  const bookings = useQuery({
    queryKey: ["bookings"],
    queryFn: () => apiRequest<ListResponse<Booking>>("/bookings/me?page=1&pageSize=8"),
  });
  const items = bookings.data?.data ?? [];
  const incoming = items.filter((booking) => booking.status === "PENDING").length;
  if (profile.isLoading || bookings.isLoading) return <div className="dashboard-content"><LoadingState label="Loading your service desk" /></div>;
  if (profile.isError) return <div className="dashboard-content"><ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} /></div>;
  if (bookings.isError) return <div className="dashboard-content"><ErrorState message={bookings.error.message} onRetry={() => void bookings.refetch()} /></div>;
  if (!profile.data || !bookings.data) return <div className="dashboard-content"><LoadingState label="Loading your service desk" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading">
        <div><span className="section-mark">TECHNICIAN / WORKSPACE</span><h1>Your service desk, {session?.user.name.split(" ")[0]}.</h1><p>Keep your profile, service coverage and booking requests current.</p></div>
        <Link className="button button-primary" to="/technician/profile">Edit professional profile</Link>
      </div>
      <>
          {profile.data.verificationStatus !== "APPROVED" && (
            <Notice tone={profile.data.verificationStatus === "REJECTED" ? "warning" : "info"}>
              Verification status: <strong>{profile.data.verificationStatus.toLowerCase()}</strong>. {profile.data.listingNote ?? "Add services and coverage, then ask an administrator to review your submitted details."}
            </Notice>
          )}
          <div className="dashboard-summary">
            <div><span>Requests needing a response</span><strong>{incoming}</strong><small>From your latest bookings</small></div>
            <div><span>Services listed</span><strong>{profile.data.services.length}</strong><small>Manage services and coverage</small></div>
            <div><span>Completed in latest bookings</span><strong>{items.filter((booking) => booking.status === "COMPLETED").length}</strong><small>Actual records in this view</small></div>
          </div>
          <section className="dashboard-section">
            <div className="section-heading-row"><div><span className="section-mark">CUSTOMER REQUESTS</span><h2>Latest bookings</h2></div><Link to="/technician/bookings">All requests <ArrowRight size={15} /></Link></div>
            {items.length === 0 ? <EmptyState title="No customer requests yet." /> : (
              <div className="booking-list">{items.slice(0, 5).map((booking) => (
                <article className="booking-summary-row" key={booking.id}>
                  <div className="booking-service-mark">{booking.subcategory.name.slice(0, 1)}</div>
                  <div className="booking-summary-main"><strong>{booking.subcategory.name}</strong><span>{booking.customer.name}</span><small>{booking.locality}, {booking.city} · {formatDateTime(booking.preferredAt)}</small></div>
                  <span className={`status-tag status-${booking.status.toLowerCase()}`}>{booking.status.replaceAll("_", " ")}</span>
                  <Link className="button button-text" to={`/technician/bookings/${booking.id}`}>Open <ArrowRight size={15} /></Link>
                </article>
              ))}</div>
            )}
          </section>
      </>
    </div>
  );
}

export function TechnicianBookingsPage() {
  const query = useQuery({
    queryKey: ["bookings"],
    queryFn: () => apiRequest<ListResponse<Booking>>("/bookings/me?page=1&pageSize=50"),
  });
  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading bookings" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  if (!query.data) return <div className="dashboard-content"><LoadingState label="Loading bookings" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">REQUESTS / HISTORY</span><h1>Customer bookings.</h1><p>Accept or reject new requests, then follow each repair through its recorded status.</p></div></div>
      {query.data.data.length === 0 ? <EmptyState title="No bookings have been submitted." /> : (
        <div className="booking-list">{query.data.data.map((booking) => (
          <article className="booking-summary-row" key={booking.id}>
            <div className="booking-service-mark">{booking.subcategory.name.slice(0, 1)}</div>
            <div className="booking-summary-main"><strong>{booking.subcategory.name}</strong><span>{booking.customer.name}</span><small>{booking.locality}, {booking.city} · {formatDateTime(booking.preferredAt)}</small></div>
            <span className={`status-tag status-${booking.status.toLowerCase()}`}>{booking.status.replaceAll("_", " ")}</span>
            <Link className="button button-text" to={`/technician/bookings/${booking.id}`}>Open <ArrowRight size={15} /></Link>
          </article>
        ))}</div>
      )}
    </div>
  );
}

export function TechnicianProfileSettingsPage() {
  const queryClient = useQueryClient();
  const query = useTechnicianProfile();
  const schema = z.object({
    name: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(30).optional(),
    businessName: z.string().trim().min(2).max(120),
    description: z.string().trim().min(20).max(1200),
    experienceYears: z.number().int().min(0).max(60),
    publicPhone: z.boolean(),
    serviceRadiusKm: z.number().min(1).max(100),
  });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { reset } = form;
  useEffect(() => {
    if (query.data) {
      reset({
        name: "",
        phone: "",
        businessName: query.data.businessName,
        description: query.data.description,
        experienceYears: query.data.experienceYears,
        publicPhone: query.data.publicPhone,
        serviceRadiusKm: query.data.serviceRadiusKm,
      });
    }
  }, [query.data, reset]);
  const update = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => apiRequest("/technicians/me/profile", {
      method: "PATCH",
      body: (() => {
        const { name, phone, ...profileFields } = values;
        return {
          ...profileFields,
          ...(name?.trim() ? { name: name.trim() } : {}),
          ...(phone !== undefined ? { phone: phone.trim() || null } : {}),
        };
      })(),
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["technician-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["auth"] });
    },
  });
  if (query.isLoading) return <LoadingState label="Loading professional profile" />;
  if (query.isError) return <ErrorState message={query.error.message} />;
  if (!query.data) return <LoadingState label="Loading professional profile" />;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">PUBLIC LISTING DETAILS</span><h1>Professional profile.</h1><p>Profile edits return a listing to pending review so the public details can be checked.</p></div></div>
      <div className="listing-review-line"><span className={`status-tag status-${query.data.verificationStatus.toLowerCase()}`}>{query.data.verificationStatus}</span>{query.data.listingNote && <span>{query.data.listingNote}</span>}</div>
      <section className="dashboard-section compact-form-section">
        <form className="stacked-form" onSubmit={form.handleSubmit((values) => update.mutate(values))} noValidate>
          <div className="form-grid-two">
            <label><span className="field-label">Your account name</span><input className="pattern-input" {...form.register("name")} placeholder="Leave blank to keep current" /></label>
            <label><span className="field-label">Contact phone</span><input className="pattern-input" {...form.register("phone")} placeholder="Add or update phone" /></label>
          </div>
          <label><span className="field-label">Business or shop name</span><input className="pattern-input" {...form.register("businessName")} /></label>
          <label><span className="field-label">Professional description</span><textarea rows={5} className="pattern-input" {...form.register("description")} /></label>
          <div className="form-grid-two">
            <label><span className="field-label">Years of experience</span><input type="number" min={0} max={60} className="pattern-input" {...form.register("experienceYears", { valueAsNumber: true })} /></label>
            <label><span className="field-label">Service radius in km</span><input type="number" min={1} max={100} className="pattern-input" {...form.register("serviceRadiusKm", { valueAsNumber: true })} /></label>
          </div>
          <label className="checkbox-line"><input type="checkbox" {...form.register("publicPhone")} /> Show my phone number on my public listing</label>
          {update.isSuccess && <Notice tone="success">Profile saved. The listing is pending admin review.</Notice>}
          {update.isError && <Notice tone="warning">{update.error instanceof ApiError ? update.error.message : "Profile could not be saved."}</Notice>}
          <button type="submit" className="button button-primary" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save profile"} <ArrowRight size={16} /></button>
        </form>
      </section>
    </div>
  );
}

export function TechnicianServicesPage() {
  const queryClient = useQueryClient();
  const profile = useTechnicianProfile();
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => apiRequest<Category[]>("/categories") });
  const [selected, setSelected] = useState<string[]>([]);
  const [areaMessage, setAreaMessage] = useState("");
  useEffect(() => {
    if (profile.data) setSelected(profile.data.services.map((service) => service.subcategoryId));
  }, [profile.data]);
  const saveServices = useMutation({
    mutationFn: () => apiRequest("/technicians/me/services", {
      method: "PUT",
      body: { services: selected.map((subcategoryId) => ({ subcategoryId })) },
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["technician-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["technician-search"] });
    },
  });
  const areaSchema = z.object({
    locality: z.string().trim().min(1).max(100),
    city: z.string().trim().min(1).max(100),
    radiusKm: z.number().min(1).max(100),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  }).refine((value) => (value.latitude === undefined) === (value.longitude === undefined), {
    message: "Coordinates must be supplied as a pair.",
  });
  const areaForm = useForm<z.infer<typeof areaSchema>>({
    resolver: zodResolver(areaSchema),
    defaultValues: { locality: "", city: "", radiusKm: 15 },
  });
  const addArea = useMutation({
    mutationFn: (values: z.infer<typeof areaSchema>) => apiRequest("/technicians/me/areas", { method: "POST", body: values }),
    onSuccess: async () => {
      areaForm.reset({ locality: "", city: "", radiusKm: 15 });
      setAreaMessage("");
      await queryClient.invalidateQueries({ queryKey: ["technician-profile"] });
    },
  });
  const removeArea = useMutation({
    mutationFn: (id: string) => apiRequest(`/technicians/me/areas/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["technician-profile"] }),
  });
  const useLocation = () => {
    setAreaMessage("");
    if (!navigator.geolocation) {
      setAreaMessage("Location is unavailable. You can enter a locality and radius manually.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        areaForm.setValue("latitude", coords.latitude);
        areaForm.setValue("longitude", coords.longitude);
        setAreaMessage("Coordinates added to this service area.");
      },
      () => setAreaMessage("Location permission was not available. Manual service-area entry still works."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };
  if (profile.isLoading || categories.isLoading) return <LoadingState label="Loading service settings" />;
  if (profile.isError) return <ErrorState message={profile.error.message} />;
  if (categories.isError) return <ErrorState message={categories.error.message} />;
  if (!profile.data || !categories.data) return <LoadingState label="Loading service settings" />;

  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">SERVICE INDEX / COVERAGE</span><h1>Services and areas.</h1><p>Public search matches the listed repair service and the service areas you configure.</p></div></div>
      <div className="customer-address-layout">
        <section className="dashboard-section">
          <div className="section-heading-row"><h2>Repair services</h2><span>{selected.length} SELECTED</span></div>
          <div className="service-checklist">
            {categories.data.map((category) => <fieldset key={category.id} className="service-fieldset">
              <legend>{category.name}</legend>
              {category.subcategories.map((service) => (
                <label key={service.id} className="checkbox-line">
                  <input
                    type="checkbox"
                    checked={selected.includes(service.id)}
                    onChange={(event) => setSelected((current) => event.target.checked ? [...current, service.id] : current.filter((id) => id !== service.id))}
                  />
                  {service.name}
                </label>
              ))}
            </fieldset>)}
          </div>
          {saveServices.isSuccess && <Notice tone="success">Services saved. Your listing is pending review.</Notice>}
          {saveServices.isError && <Notice tone="warning">{saveServices.error.message}</Notice>}
          <button className="button button-primary" onClick={() => saveServices.mutate()} disabled={saveServices.isPending}>{saveServices.isPending ? "Saving…" : "Save service list"} <ArrowRight size={16} /></button>
        </section>

        <section className="dashboard-section">
          <div className="section-heading-row"><h2>Service areas</h2><span>{profile.data.serviceAreas.length} AREAS</span></div>
          {profile.data.serviceAreas.length === 0 ? <EmptyState title="Add at least one service area." /> : <div className="area-list">{profile.data.serviceAreas.map((area) => (
            <article key={area.id} className="area-row"><div><strong>{area.locality}, {area.city}</strong><small>Up to {area.radiusKm} km from the listed area</small></div><button className="icon-button" aria-label={`Remove ${area.locality}`} onClick={() => removeArea.mutate(area.id)}><Trash2 size={16} /></button></article>
          ))}</div>}
          <form className="stacked-form area-form" onSubmit={areaForm.handleSubmit((values) => addArea.mutate(values))} noValidate>
            <h3>Add a coverage area</h3>
            <div className="form-grid-two"><label><span className="field-label">Locality</span><input className="pattern-input" {...areaForm.register("locality")} /></label><label><span className="field-label">City</span><input className="pattern-input" {...areaForm.register("city")} /></label></div>
            <label><span className="field-label">Coverage radius (km)</span><input type="number" min={1} max={100} className="pattern-input" {...areaForm.register("radiusKm", { valueAsNumber: true })} /></label>
            <button type="button" className="button button-outline" onClick={useLocation}><LocateFixed size={16} /> Set area coordinates (optional)</button>
            {areaMessage && <p className="form-message" role="status">{areaMessage}</p>}
            {addArea.isError && <Notice tone="warning">{addArea.error instanceof ApiError ? addArea.error.message : "Area could not be saved."}</Notice>}
            <button type="submit" className="button button-primary" disabled={addArea.isPending}>{addArea.isPending ? "Saving…" : "Add service area"} <Plus size={16} /></button>
          </form>
        </section>
      </div>
    </div>
  );
}

export function TechnicianAvailabilityPage() {
  const profile = useTechnicianProfile();
  const queryClient = useQueryClient();
  const [schedule, setSchedule] = useState<TechnicianWorkspaceProfile["availability"]>([]);
  const [dayOfWeek, setDay] = useState(1);
  const [startTime, setStart] = useState("09:00");
  const [endTime, setEnd] = useState("17:00");
  useEffect(() => {
    if (profile.data) setSchedule(profile.data.availability);
  }, [profile.data]);
  const save = useMutation({
    mutationFn: () => apiRequest("/technicians/me/availability", {
      method: "PUT",
      body: {
        availability: schedule.map(({ dayOfWeek: day, startTime: start, endTime: end, isAvailable }) => ({
          dayOfWeek: day,
          startTime: start,
          endTime: end,
          isAvailable,
        })),
      },
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["technician-profile"] }),
  });
  if (profile.isLoading) return <LoadingState label="Loading weekly availability" />;
  if (profile.isError) return <ErrorState message={profile.error.message} />;
  if (!profile.data) return <LoadingState label="Loading weekly availability" />;

  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">UTC / WEEKLY HOURS</span><h1>Availability schedule.</h1><p>These are recurring hours, stored and displayed in UTC. No real-time availability is implied.</p></div></div>
      <section className="dashboard-section compact-form-section">
        {schedule.length === 0 ? <EmptyState title="No weekly hours listed." /> : <ul className="schedule-list">{schedule.map((slot, index) => (
          <li key={`${slot.dayOfWeek}-${slot.startTime}-${index}`}><span>{days[slot.dayOfWeek]}</span><strong>{slot.startTime} - {slot.endTime} UTC</strong><button className="icon-button" aria-label={`Remove ${days[slot.dayOfWeek]} hours`} onClick={() => setSchedule((current) => current.filter((_, position) => position !== index))}><Trash2 size={16} /></button></li>
        ))}</ul>}
        <div className="schedule-add">
          <label><span className="field-label">Day</span><select className="pattern-input" value={dayOfWeek} onChange={(event) => setDay(Number(event.target.value))}>{days.map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label>
          <label><span className="field-label">From</span><input className="pattern-input" type="time" value={startTime} onChange={(event) => setStart(event.target.value)} /></label>
          <label><span className="field-label">To</span><input className="pattern-input" type="time" value={endTime} onChange={(event) => setEnd(event.target.value)} /></label>
          <button className="button button-outline" onClick={() => {
            if (startTime >= endTime) return;
            setSchedule((current) => [...current, { id: `new-${Date.now()}`, dayOfWeek, startTime, endTime, isAvailable: true }]);
          }}><Plus size={16} /> Add hours</button>
        </div>
        {save.isSuccess && <Notice tone="success">Weekly availability saved.</Notice>}
        {save.isError && <Notice tone="warning">{save.error.message}</Notice>}
        <button className="button button-primary" onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save weekly schedule"} <ArrowRight size={16} /></button>
      </section>
    </div>
  );
}
