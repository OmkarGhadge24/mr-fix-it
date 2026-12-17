import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Plus, ShieldAlert, X } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { z } from "zod";
import { EmptyState, ErrorState, LoadingState, Notice } from "../components/Feedback";
import { ApiError, apiRequest, type Booking, type Category, type ListResponse } from "../lib/api";
import { formatDate } from "../lib/format";

interface AdminDashboard {
  counts: { customers: number; technicians: number; pendingTechnicians: number; bookings: number };
  bookingsByStatus: Array<{ status: string; count: number }>;
  recentBookings: Array<{
    id: string;
    status: string;
    createdAt: string;
    customer: { name: string };
    technician: { businessName: string };
    subcategory: { name: string };
  }>;
}

interface PendingProfile {
  id: string;
  businessName: string;
  description: string;
  experienceYears: number;
  createdAt: string;
  verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  user: { name: string; email: string; phone: string | null };
  services: Array<{ subcategory: { name: string; category: { name: string } } }>;
  serviceAreas: Array<{ locality: string; city: string; radiusKm: number }>;
}

export function AdminHomePage() {
  const query = useQuery({ queryKey: ["admin-dashboard"], queryFn: () => apiRequest<AdminDashboard>("/admin/dashboard") });
  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading platform summary" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  const data = query.data;
  if (!data) return <div className="dashboard-content"><LoadingState label="Loading platform summary" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">PLATFORM / ADMIN</span><h1>Platform overview.</h1><p>Current totals and booking activity from the application database.</p></div></div>
      <div className="dashboard-summary admin-summary">
        <div><span>Customers</span><strong>{data.counts.customers}</strong><small>Active and suspended accounts</small></div>
        <div><span>Technician profiles</span><strong>{data.counts.technicians}</strong><small>All listing statuses</small></div>
        <div><span>Pending review</span><strong>{data.counts.pendingTechnicians}</strong><small>Technician listings awaiting review</small></div>
        <div><span>Total bookings</span><strong>{data.counts.bookings}</strong><small>Database records</small></div>
      </div>
      <div className="admin-analytics">
        <section className="dashboard-section chart-section">
          <div className="section-heading-row"><div><span className="section-mark">LIVE COUNTS</span><h2>Bookings by current status</h2></div></div>
          {data.bookingsByStatus.length === 0 ? <EmptyState title="No bookings have been recorded." /> : (
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.bookingsByStatus} margin={{ top: 8, right: 12, bottom: 8, left: -18 }}>
                  <CartesianGrid stroke="#c7c0ad" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="status" tick={{ fill: "#37413b", fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "#536158", fontSize: 12 }} />
                  <Tooltip cursor={{ fill: "#e5ddc8" }} />
                  <Bar dataKey="count" fill="#728477" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
        <section className="dashboard-section">
          <div className="section-heading-row"><div><span className="section-mark">MOST RECENT</span><h2>Recent bookings</h2></div></div>
          {data.recentBookings.length === 0 ? <EmptyState title="No recent bookings." /> : <div className="admin-recent-list">{data.recentBookings.map((booking) => (
            <article key={booking.id}><strong>{booking.subcategory.name}</strong><span>{booking.customer.name} / {booking.technician.businessName}</span><small>{booking.status.replaceAll("_", " ")} · {formatDate(booking.createdAt)}</small></article>
          ))}</div>}
        </section>
      </div>
    </div>
  );
}

export function AdminReviewQueuePage() {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: ["admin-pending-technicians"],
    queryFn: () => apiRequest<ListResponse<PendingProfile>>("/admin/technicians/pending?page=1&pageSize=50"),
  });
  const review = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "APPROVED" | "REJECTED" }) => apiRequest(
      `/admin/technicians/${id}/review`,
      { method: "PATCH", body: { decision, note: notes[id]?.trim() || null } },
    ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-pending-technicians"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
  });
  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading applications" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  if (!query.data) return <div className="dashboard-content"><LoadingState label="Loading applications" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">LISTING REVIEW</span><h1>Technician applications.</h1><p>Review services and coverage before making a listing visible. Approval is not a background check.</p></div></div>
      {query.data.data.length === 0 ? <EmptyState title="No technician listings are waiting for review." /> : (
        <div className="review-queue">{query.data.data.map((profile) => (
          <article className="review-queue-entry" key={profile.id}>
            <div className="review-queue-title"><div><span className="section-mark">APPLICATION / {profile.id.slice(-6).toUpperCase()}</span><h2>{profile.businessName}</h2></div><div><span className={`status-tag status-${profile.verificationStatus.toLowerCase()}`}>Verification {profile.verificationStatus}</span><span>{formatDate(profile.createdAt)}</span></div></div>
            <p>{profile.description}</p>
            <div className="review-metadata"><span>{profile.user.name} · {profile.user.email}</span><span>{profile.experienceYears} years' experience</span></div>
            <div className="review-metadata"><span><strong>Services:</strong> {profile.services.map((service) => `${service.subcategory.category.name} / ${service.subcategory.name}`).join(", ") || "None listed"}</span></div>
            <div className="review-metadata"><span><strong>Coverage:</strong> {profile.serviceAreas.map((area) => `${area.locality}, ${area.city} (up to ${area.radiusKm} km)`).join("; ") || "None listed"}</span></div>
            <label className="field-label">Review note (optional)<textarea className="pattern-input review-note" rows={2} value={notes[profile.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [profile.id]: event.target.value }))} /></label>
            <div className="form-actions"><button className="button button-primary" onClick={() => review.mutate({ id: profile.id, decision: "APPROVED" })} disabled={review.isPending}><Check size={16} /> Approve listing</button><button className="button button-outline" onClick={() => review.mutate({ id: profile.id, decision: "REJECTED" })} disabled={review.isPending}><X size={16} /> Request changes / reject</button></div>
          </article>
        ))}</div>
      )}
      {review.isError && <Notice tone="warning">{review.error instanceof ApiError ? review.error.message : "The listing decision could not be saved."}</Notice>}
    </div>
  );
}

export function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-categories"], queryFn: () => apiRequest<Category[]>("/admin/categories") });
  const [categoryId, setCategoryId] = useState("");
  const categorySchema = z.object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
    description: z.string().trim().min(5).max(500),
  });
  const subcategorySchema = z.object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  });
  const categoryForm = useForm<z.infer<typeof categorySchema>>({ resolver: zodResolver(categorySchema) });
  const subcategoryForm = useForm<z.infer<typeof subcategorySchema>>({ resolver: zodResolver(subcategorySchema) });
  const createCategory = useMutation({
    mutationFn: (values: z.infer<typeof categorySchema>) => apiRequest("/admin/categories", { method: "POST", body: values }),
    onSuccess: async () => { categoryForm.reset(); await queryClient.invalidateQueries({ queryKey: ["admin-categories"] }); await queryClient.invalidateQueries({ queryKey: ["categories"] }); },
  });
  const createSubcategory = useMutation({
    mutationFn: (values: z.infer<typeof subcategorySchema>) => apiRequest(`/admin/categories/${categoryId}/subcategories`, { method: "POST", body: values }),
    onSuccess: async () => { subcategoryForm.reset(); await queryClient.invalidateQueries({ queryKey: ["admin-categories"] }); await queryClient.invalidateQueries({ queryKey: ["categories"] }); },
  });
  const toggleSubcategory = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => apiRequest(`/admin/subcategories/${id}`, { method: "PATCH", body: { isActive } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-categories"] }),
  });
  if (query.isLoading) return <LoadingState label="Loading service categories" />;
  if (query.isError) return <ErrorState message={query.error.message} />;
  if (!query.data) return <LoadingState label="Loading service categories" />;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">SERVICE TAXONOMY</span><h1>Categories and services.</h1><p>Changes here update the live service index.</p></div></div>
      <div className="admin-category-layout">
        <section className="dashboard-section">
          <h2>Active catalog</h2>
          {query.data.map((category) => <article key={category.id} className="catalog-category"><div><h3>{category.name}</h3><span>{category.slug}</span></div><p>{category.description}</p><ul>{category.subcategories.map((service) => <li key={service.id}><span>{service.name}</span><span className={service.isActive ? "catalog-active" : "catalog-inactive"}>{service.isActive ? "Active" : "Disabled"}</span><button className="text-button" onClick={() => toggleSubcategory.mutate({ id: service.id, isActive: !service.isActive })}>{service.isActive ? "Disable" : "Enable"}</button></li>)}</ul></article>)}
        </section>
        <aside>
          <section className="dashboard-section">
            <h2>Add category</h2>
            <form className="stacked-form" onSubmit={categoryForm.handleSubmit((values) => createCategory.mutate(values))}>
              <label><span className="field-label">Name</span><input className="pattern-input" {...categoryForm.register("name")} /></label>
              <label><span className="field-label">Slug</span><input className="pattern-input" {...categoryForm.register("slug")} /></label>
              <label><span className="field-label">Description</span><textarea rows={3} className="pattern-input" {...categoryForm.register("description")} /></label>
              {createCategory.isError && <Notice tone="warning">{createCategory.error.message}</Notice>}
              <button type="submit" className="button button-primary" disabled={createCategory.isPending}>Add category <Plus size={16} /></button>
            </form>
          </section>
          <section className="dashboard-section">
            <h2>Add subcategory</h2>
            <form className="stacked-form" onSubmit={subcategoryForm.handleSubmit((values) => createSubcategory.mutate(values))}>
              <label><span className="field-label">Category</span><select className="pattern-input" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Choose category</option>{query.data.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
              <label><span className="field-label">Name</span><input className="pattern-input" {...subcategoryForm.register("name")} /></label>
              <label><span className="field-label">Slug</span><input className="pattern-input" {...subcategoryForm.register("slug")} /></label>
              {createSubcategory.isError && <Notice tone="warning">{createSubcategory.error.message}</Notice>}
              <button type="submit" className="button button-primary" disabled={!categoryId || createSubcategory.isPending}>Add service <Plus size={16} /></button>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  accountStatus: "ACTIVE" | "SUSPENDED";
  createdAt: string;
  technicianProfile: {
    businessName: string;
    listingStatus: string;
    verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  } | null;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () => apiRequest<ListResponse<AdminUser>>(`/admin/users?page=1&pageSize=50${search ? `&search=${encodeURIComponent(search)}` : ""}`),
  });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "ACTIVE" | "SUSPENDED" }) => apiRequest(`/admin/users/${id}/status`, { method: "PATCH", body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });
  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading users" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  if (!query.data) return <div className="dashboard-content"><LoadingState label="Loading users" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">PLATFORM ACCOUNTS</span><h1>Users.</h1><p>Review account roles and account status. Password hashes are never shown.</p></div></div>
      <label className="search-users"><span className="field-label">Search name or email</span><input className="pattern-input" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {query.data.data.length === 0 ? <EmptyState title="No accounts match this search." /> : (
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Technician listing</th><th>Account action</th></tr></thead><tbody>
          {query.data.data.map((user) => <tr key={user.id}><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td><span className={`status-tag status-${user.accountStatus.toLowerCase()}`}>{user.accountStatus}</span></td><td>{user.technicianProfile ? `${user.technicianProfile.businessName} / ${user.technicianProfile.verificationStatus}` : "-"}</td><td><button className="text-button" onClick={() => update.mutate({ id: user.id, status: user.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE" })}>{user.accountStatus === "ACTIVE" ? "Suspend" : "Reactivate"}</button></td></tr>)}
        </tbody></table></div>
      )}
    </div>
  );
}

interface AdminReview {
  id: string;
  rating: number;
  reviewText: string | null;
  status: "APPROVED" | "HIDDEN";
  createdAt: string;
  customer: { name: string; email: string };
  technician: { businessName: string };
  booking: { id: string; status: string };
}

interface AdminReport {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: "OPEN" | "REVIEWED" | "DISMISSED";
  createdAt: string;
  reporter: { name: string; email: string };
}

export function AdminModerationPage() {
  const queryClient = useQueryClient();
  const reviews = useQuery({ queryKey: ["admin-reviews"], queryFn: () => apiRequest<ListResponse<AdminReview>>("/admin/reviews?page=1&pageSize=50") });
  const reports = useQuery({ queryKey: ["admin-reports"], queryFn: () => apiRequest<ListResponse<AdminReport>>("/admin/reports?page=1&pageSize=50") });
  const reviewUpdate = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "APPROVED" | "HIDDEN" }) => apiRequest(`/admin/reviews/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["admin-reviews"] }); await queryClient.invalidateQueries({ queryKey: ["technician"] }); },
  });
  const reportUpdate = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "REVIEWED" | "DISMISSED" }) => apiRequest(`/admin/reports/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-reports"] }),
  });
  if (reviews.isLoading || reports.isLoading) return <LoadingState label="Loading moderation records" />;
  if (reviews.isError) return <ErrorState message={reviews.error.message} />;
  if (reports.isError) return <ErrorState message={reports.error.message} />;
  if (!reviews.data || !reports.data) return <LoadingState label="Loading moderation records" />;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">TRUST AND SAFETY</span><h1>Bookings and reports.</h1><p>Review platform records and moderate reported listings or reviews.</p></div></div>
      <section className="dashboard-section">
        <div className="section-heading-row"><h2>Customer reviews</h2><span>{reviews.data.meta.total} REVIEWS</span></div>
        {reviews.data.data.length === 0 ? <EmptyState title="No customer reviews have been submitted." /> : <div className="review-list">{reviews.data.data.map((review) => <article className="review-entry" key={review.id}><div><strong>{review.technician.businessName}</strong><span>{review.rating} / 5 · {review.status}</span></div><p>{review.reviewText || "No written comment."}</p><small>By {review.customer.name} · Booking {review.booking.id}</small><button className="text-button" onClick={() => reviewUpdate.mutate({ id: review.id, status: review.status === "APPROVED" ? "HIDDEN" : "APPROVED" })}>{review.status === "APPROVED" ? "Hide review" : "Restore review"}</button></article>)}</div>}
      </section>
      <section className="dashboard-section">
        <div className="section-heading-row"><h2>Content reports</h2><span>{reports.data.meta.total} REPORTS</span></div>
        {reports.data.data.length === 0 ? <EmptyState title="No content reports have been filed." /> : <div className="report-list">{reports.data.data.map((report) => <article key={report.id} className="report-row"><ShieldAlert size={18} /><div><strong>{report.targetType} · {report.status}</strong><p>{report.reason}</p><small>Reported by {report.reporter.name} · Target {report.targetId}</small></div><div className="report-actions"><button className="text-button" onClick={() => reportUpdate.mutate({ id: report.id, status: "REVIEWED" })}>Mark reviewed</button><button className="text-button" onClick={() => reportUpdate.mutate({ id: report.id, status: "DISMISSED" })}>Dismiss</button></div></article>)}</div>}
      </section>
      {(reviewUpdate.isError || reportUpdate.isError) && <Notice tone="warning">{(reviewUpdate.error ?? reportUpdate.error)?.message ?? "Moderation change failed."}</Notice>}
    </div>
  );
}

export function AdminBookingsPage() {
  const query = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: () => apiRequest<ListResponse<Booking>>("/admin/bookings?page=1&pageSize=50"),
  });
  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading platform bookings" /></div>;
  if (query.isError) return <div className="dashboard-content"><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></div>;
  if (!query.data) return <div className="dashboard-content"><LoadingState label="Loading platform bookings" /></div>;
  return (
    <div className="dashboard-content">
      <div className="dashboard-heading"><div><span className="section-mark">BOOKING OPERATIONS</span><h1>Platform bookings.</h1><p>Administrative view of all booking statuses, estimates and final-charge records.</p></div></div>
      {query.data.data.length === 0 ? <EmptyState title="No platform bookings yet." /> : <div className="booking-list">{query.data.data.map((booking) => <article className="booking-summary-row" key={booking.id}><div className="booking-service-mark">{booking.subcategory.name.slice(0, 1)}</div><div className="booking-summary-main"><strong>{booking.subcategory.name}</strong><span>{booking.customer.name} / {booking.technician.businessName}</span><small>{booking.locality}, {booking.city} · {formatDate(booking.createdAt)}</small></div><span className={`status-tag status-${booking.status.toLowerCase()}`}>{booking.status.replaceAll("_", " ")}</span>{booking.finalCharges && <span>{booking.finalCharges.finalTotal} final</span>}</article>)}</div>}
      <div className="admin-links"><a href="/admin/moderation">Review reports and moderation <ArrowRight size={15} /></a></div>
    </div>
  );
}
