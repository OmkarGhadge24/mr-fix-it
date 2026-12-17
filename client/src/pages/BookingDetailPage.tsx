import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Clock3, FileText } from "lucide-react";
import { useForm, type FieldPath, type FieldValues, type UseFormRegister } from "react-hook-form";
import { Link, useParams } from "react-router-dom";
import { z } from "zod";
import { EmptyState, ErrorState, LoadingState, Notice } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiRequest, type Booking, type QuotationDetail } from "../lib/api";
import { formatDate, formatDateTime } from "../lib/format";

interface BookingDetail extends Booking {
  addressId: string | null;
  statusHistory: Array<{
    id: string;
    oldStatus: Booking["status"] | null;
    newStatus: Booking["status"];
    note: string | null;
    createdAt: string;
    actor: { name: string; role: string };
  }>;
  review: { id: string; rating: number; reviewText: string | null; createdAt: string } | null;
  quotation: QuotationDetail | null;
}

const quotationSchema = z.object({
  inspectionAmount: z.number().min(0).max(10000000),
  labourAmount: z.number().min(0).max(10000000),
  partsAmount: z.number().min(0).max(10000000),
  otherAmount: z.number().min(0).max(10000000),
  otherDescription: z.string().max(200).optional(),
  notes: z.string().max(1200).optional(),
});

const chargesSchema = z.object({
  labourAmount: z.number().min(0).max(10000000),
  partsAmount: z.number().min(0).max(10000000),
  otherAmount: z.number().min(0).max(10000000),
  otherDescription: z.string().max(200).optional(),
  paymentMethod: z.string().max(50).optional(),
  markedPaid: z.boolean(),
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  reviewText: z.string().max(1200).optional(),
});

const estimateDecisionSchema = z.object({
  response: z.string().max(1000).optional(),
});

function moneyInput<TFieldValues extends FieldValues, TName extends FieldPath<TFieldValues>>(
  register: UseFormRegister<TFieldValues>,
  name: TName,
  label: string,
) {
  return (
  <label><span className="field-label">{label}</span><input className="pattern-input" type="number" min={0} step="0.01" {...register(name, { valueAsNumber: true })} /></label>
  );
}

export function BookingDetailPage() {
  const { bookingId = "" } = useParams();
  const { data: session } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["booking", bookingId],
    queryFn: () => apiRequest<BookingDetail>(`/bookings/${bookingId}`),
    enabled: Boolean(bookingId),
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
    await queryClient.invalidateQueries({ queryKey: ["bookings"] });
    await queryClient.invalidateQueries({ queryKey: ["technician"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
  };
  const statusMutation = useMutation({
    mutationFn: (status: "ACCEPTED" | "REJECTED" | "ON_THE_WAY" | "IN_PROGRESS") =>
      apiRequest(`/bookings/${bookingId}/status`, { method: "PATCH", body: { status } }),
    onSuccess: refresh,
  });
  const cancelMutation = useMutation({
    mutationFn: () => apiRequest(`/bookings/${bookingId}/cancel`, { method: "PATCH", body: {} }),
    onSuccess: refresh,
  });
  const quoteForm = useForm<z.infer<typeof quotationSchema>>({
    resolver: zodResolver(quotationSchema),
    defaultValues: {
      inspectionAmount: 0,
      labourAmount: 0,
      partsAmount: 0,
      otherAmount: 0,
      otherDescription: "",
      notes: "",
    },
  });
  const saveQuote = useMutation({
    mutationFn: (values: z.infer<typeof quotationSchema>) => apiRequest(`/bookings/${bookingId}/quotation`, {
      method: "POST",
      body: { ...values, otherDescription: values.otherDescription || null, notes: values.notes || null },
    }),
    onSuccess: refresh,
  });
  const estimateDecisionForm = useForm<z.infer<typeof estimateDecisionSchema>>({
    resolver: zodResolver(estimateDecisionSchema),
    defaultValues: { response: "" },
  });
  const decideEstimate = useMutation({
    mutationFn: ({ decision, response }: { decision: "APPROVED" | "REJECTED"; response?: string }) =>
      apiRequest(`/bookings/${bookingId}/quotation/decision`, {
        method: "PATCH",
        body: { decision, response: response || null },
      }),
    onSuccess: refresh,
  });
  const chargeForm = useForm<z.infer<typeof chargesSchema>>({
    resolver: zodResolver(chargesSchema),
    defaultValues: { labourAmount: 0, partsAmount: 0, otherAmount: 0, otherDescription: "", paymentMethod: "", markedPaid: false },
  });
  const saveCharges = useMutation({
    mutationFn: (values: z.infer<typeof chargesSchema>) => apiRequest(`/bookings/${bookingId}/final-charges`, {
      method: "POST",
      body: { ...values, otherDescription: values.otherDescription || null, paymentMethod: values.paymentMethod || null },
    }),
    onSuccess: refresh,
  });
  const reviewForm = useForm<z.infer<typeof reviewSchema>>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 5, reviewText: "" },
  });
  const submitReview = useMutation({
    mutationFn: (values: z.infer<typeof reviewSchema>) => apiRequest(`/bookings/${bookingId}/review`, {
      method: "POST",
      body: { ...values, reviewText: values.reviewText || null },
    }),
    onSuccess: async () => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["technician-reviews"] });
    },
  });

  if (query.isLoading) return <div className="dashboard-content"><LoadingState label="Loading booking details" /></div>;
  if (query.isError || !query.data) return <div className="dashboard-content"><ErrorState message={query.error?.message ?? "Booking could not be found."} /><Link className="button button-outline" to={session?.user.role === "TECHNICIAN" ? "/technician/bookings" : "/customer/bookings"}>Back to bookings</Link></div>;

  const booking = query.data;
  const isTechnician = session?.user.role === "TECHNICIAN";
  const canCancel = ["PENDING", "ACCEPTED", "ON_THE_WAY", "IN_PROGRESS"].includes(booking.status);
  const estimateApproved = booking.quotation?.currentRevision?.decisionStatus === "APPROVED";
  const errors = [
    statusMutation.error,
    cancelMutation.error,
    saveQuote.error,
    decideEstimate.error,
    saveCharges.error,
    submitReview.error,
  ].filter(Boolean);

  return (
    <div className="dashboard-content">
      <Link to={isTechnician ? "/technician/bookings" : "/customer/bookings"} className="back-link"><ArrowLeft size={15} /> Back to bookings</Link>
      <div className="dashboard-heading booking-detail-heading">
        <div><span className="section-mark">BOOKING / {booking.id.slice(-8).toUpperCase()}</span><h1>{booking.subcategory.name} repair.</h1><p>{booking.technician.businessName} · {booking.locality}, {booking.city}</p></div>
        <span className={`status-tag status-${booking.status.toLowerCase()}`}>{booking.status.replaceAll("_", " ")}</span>
      </div>
      {errors.length > 0 && <Notice tone="warning">{(errors[0] as ApiError).message ?? "The booking update could not be completed."}</Notice>}
      <div className="booking-detail-grid">
        <section className="dashboard-section booking-information">
          <div className="section-heading-row"><h2>Repair request</h2><span>CREATED {formatDate(booking.createdAt)}</span></div>
          <dl className="detail-list">
            <div><dt>Customer</dt><dd>{booking.customer.name}</dd></div>
            <div><dt>Service</dt><dd>{booking.subcategory.name}</dd></div>
            <div><dt>Preferred time</dt><dd>{formatDateTime(booking.preferredAt)} (local display)</dd></div>
            <div><dt>Service address</dt><dd>{booking.addressText}<br />{booking.locality}, {booking.city}</dd></div>
          </dl>
          <div className="issue-description"><h3>Issue description</h3><p>{booking.issueDescription}</p></div>
          {isTechnician && (
            <div className="booking-action-row">
              {booking.status === "PENDING" && <>
                <button className="button button-primary" onClick={() => statusMutation.mutate("ACCEPTED")} disabled={statusMutation.isPending}><Check size={16} /> Accept request</button>
                <button className="button button-outline" onClick={() => statusMutation.mutate("REJECTED")} disabled={statusMutation.isPending}>Reject request</button>
              </>}
              {booking.status === "ACCEPTED" && <>
                <button className="button button-outline" onClick={() => statusMutation.mutate("ON_THE_WAY")} disabled={statusMutation.isPending || !estimateApproved}>Mark on the way</button>
                <button className="button button-primary" onClick={() => statusMutation.mutate("IN_PROGRESS")} disabled={statusMutation.isPending || !estimateApproved}>Start repair</button>
              </>}
              {booking.status === "ON_THE_WAY" && <button className="button button-primary" onClick={() => statusMutation.mutate("IN_PROGRESS")} disabled={statusMutation.isPending || !estimateApproved}>Start repair</button>}
              {canCancel && <button className="text-button cancel-action" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>Cancel booking</button>}
            </div>
          )}
          {!isTechnician && canCancel && <button className="text-button cancel-action" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>Cancel this request</button>}
        </section>

        <section className="dashboard-section status-timeline-section">
          <div className="section-heading-row"><div><span className="section-mark">RECORDED HISTORY</span><h2>Status timeline</h2></div></div>
          {booking.statusHistory.length === 0 ? <EmptyState title="No status history recorded." /> : <ol className="status-timeline">{booking.statusHistory.map((entry) => (
            <li key={entry.id}><span className="timeline-node"><Clock3 size={14} /></span><div><strong>{entry.newStatus.replaceAll("_", " ")}</strong><time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time><small>By {entry.actor.name} ({entry.actor.role.toLowerCase()})</small>{entry.note && <p>{entry.note}</p>}</div></li>
          ))}</ol>}
        </section>
      </div>

      <section className="dashboard-section charge-section">
        <div className="section-heading-row"><div><span className="section-mark">ESTIMATE / FINAL CHARGES</span><h2>Repair costs.</h2></div></div>
        {booking.quotation ? (
          <div className="cost-sheet">
            <h3><FileText size={17} /> Technician estimate</h3>
            {booking.quotation.currentRevision && (
              <div className="estimate-decision-line">
                <span className={`status-tag status-${booking.quotation.currentRevision.decisionStatus.toLowerCase()}`}>
                  Estimate {booking.quotation.currentRevision.decisionStatus}
                </span>
                {booking.quotation.currentRevision.decisionAt && (
                  <small>Decided {formatDateTime(booking.quotation.currentRevision.decisionAt)}</small>
                )}
              </div>
            )}
            <CostLine label="Inspection" value={booking.quotation.inspectionAmount} />
            <CostLine label="Labour" value={booking.quotation.labourAmount} />
            <CostLine label="Parts and materials" value={booking.quotation.partsAmount} />
            <CostLine label={booking.quotation.otherDescription || "Other"} value={booking.quotation.otherAmount} />
            <CostLine label="Estimated total" value={booking.quotation.estimatedTotal} strong />
            {booking.quotation.notes && <p className="cost-notes">{booking.quotation.notes}</p>}
            {booking.quotation.validUntil && <small>Estimate valid until {formatDateTime(booking.quotation.validUntil)}</small>}
            {booking.quotation.currentRevision?.customerResponse && (
              <p className="cost-notes">Customer response: {booking.quotation.currentRevision.customerResponse}</p>
            )}
          </div>
        ) : <p className="muted-copy">No estimate has been submitted for this booking.</p>}

        {!isTechnician && booking.quotation?.currentRevision?.decisionStatus === "PENDING" && (
          <form
            className="charges-form estimate-decision-form"
            onSubmit={estimateDecisionForm.handleSubmit((values) => decideEstimate.mutate({
              decision: "APPROVED",
              response: values.response,
            }))}
          >
            <h3>Review the current estimate</h3>
            <p>Approve to allow the technician to proceed, or reject with an optional response.</p>
            <label>
              <span className="field-label">Response to the technician (optional)</span>
              <textarea rows={3} className="pattern-input" {...estimateDecisionForm.register("response")} />
            </label>
            <div className="form-actions">
              <button type="submit" className="button button-primary" disabled={decideEstimate.isPending}><Check size={16} /> Approve estimate</button>
              <button
                type="button"
                className="button button-outline"
                disabled={decideEstimate.isPending}
                onClick={estimateDecisionForm.handleSubmit((values) => decideEstimate.mutate({
                  decision: "REJECTED",
                  response: values.response,
                }))}
              >
                Reject estimate
              </button>
            </div>
          </form>
        )}

        {booking.quotation?.revisions && booking.quotation.revisions.length > 1 && (
          <div className="estimate-revision-history">
            <h3>Estimate revision history</h3>
            <p>Earlier amounts and customer decisions remain recorded when a technician sends a new estimate.</p>
            <ol>
              {booking.quotation.revisions.map((revision) => (
                <li key={revision.id}>
                  <strong>Revision {revision.version}</strong>
                  <span>{revision.decisionStatus} · {formatDateTime(revision.submittedAt)}</span>
                  <small>Total {revision.estimatedTotal} · Submitted by {revision.submittedBy.name}</small>
                  {revision.customerResponse && <p>{revision.customerResponse}</p>}
                </li>
              ))}
            </ol>
          </div>
        )}

        {booking.finalCharges ? (
          <div className="cost-sheet final-cost-sheet">
            <h3>Final charges</h3>
            <CostLine label="Labour" value={booking.finalCharges.labourAmount} />
            <CostLine label="Parts and materials" value={booking.finalCharges.partsAmount} />
            <CostLine label={booking.finalCharges.otherDescription || "Other"} value={booking.finalCharges.otherAmount} />
            <CostLine label="Final total" value={booking.finalCharges.finalTotal} strong />
            <Notice tone="info">Payment is arranged directly between you and the technician. {booking.finalCharges.markedPaid ? "The technician marked this record as paid." : "This record is not marked paid."}</Notice>
          </div>
        ) : null}

        {isTechnician && ["ACCEPTED", "ON_THE_WAY", "IN_PROGRESS"].includes(booking.status) && (
          <form className="charges-form" onSubmit={quoteForm.handleSubmit((values) => saveQuote.mutate(values))}>
            <h3>Send or update an estimate</h3>
            <div className="form-grid-two">
              {moneyInput(quoteForm.register, "inspectionAmount", "Inspection")}
              {moneyInput(quoteForm.register, "labourAmount", "Labour")}
              {moneyInput(quoteForm.register, "partsAmount", "Estimated parts")}
              {moneyInput(quoteForm.register, "otherAmount", "Other")}
            </div>
            <label><span className="field-label">Other charge description (optional)</span><input className="pattern-input" {...quoteForm.register("otherDescription")} /></label>
            <label><span className="field-label">Estimate notes</span><textarea rows={3} className="pattern-input" {...quoteForm.register("notes")} /></label>
            <button type="submit" className="button button-outline" disabled={saveQuote.isPending}>{saveQuote.isPending ? "Saving…" : booking.quotation ? "Update estimate" : "Send estimate"} <ArrowRight size={16} /></button>
          </form>
        )}

        {isTechnician && booking.status === "IN_PROGRESS" && !booking.finalCharges && (
          <form className="charges-form final-charges-form" onSubmit={chargeForm.handleSubmit((values) => saveCharges.mutate(values))}>
            <h3>Record final charges and complete the repair</h3>
            <div className="form-grid-two">
              {moneyInput(chargeForm.register, "labourAmount", "Final labour")}
              {moneyInput(chargeForm.register, "partsAmount", "Final parts")}
              {moneyInput(chargeForm.register, "otherAmount", "Other")}
              <label><span className="field-label">Payment method (record only)</span><input className="pattern-input" {...chargeForm.register("paymentMethod")} placeholder="Optional" /></label>
            </div>
            <label><span className="field-label">Other charge description</span><input className="pattern-input" {...chargeForm.register("otherDescription")} /></label>
            <label className="checkbox-line"><input type="checkbox" {...chargeForm.register("markedPaid")} /> I recorded that the customer paid me directly</label>
            <Notice tone="info">Mr Fix It does not collect or transfer payment. Recording final charges completes this booking.</Notice>
            <button type="submit" className="button button-primary" disabled={saveCharges.isPending || !estimateApproved}>{saveCharges.isPending ? "Recording…" : "Record charges and complete"} <Check size={16} /></button>
          </form>
        )}
      </section>

      {!isTechnician && booking.status === "COMPLETED" && !booking.review && (
        <section className="dashboard-section review-form-section">
          <span className="section-mark">COMPLETED BOOKING / CUSTOMER REVIEW</span>
          <h2>How did the repair go?</h2>
          <form className="stacked-form" onSubmit={reviewForm.handleSubmit((values) => submitReview.mutate(values))}>
            <label><span className="field-label">Rating</span><select className="pattern-input" {...reviewForm.register("rating", { valueAsNumber: true })}><option value={5}>5 - Great</option><option value={4}>4 - Good</option><option value={3}>3 - Okay</option><option value={2}>2 - Poor</option><option value={1}>1 - Very poor</option></select></label>
            <label><span className="field-label">Written review (optional)</span><textarea className="pattern-input" rows={4} {...reviewForm.register("reviewText")} /></label>
            {submitReview.isError && <Notice tone="warning">{submitReview.error instanceof ApiError ? submitReview.error.message : "The review could not be saved."}</Notice>}
            <button type="submit" className="button button-primary" disabled={submitReview.isPending}>{submitReview.isPending ? "Submitting…" : "Submit review"} <ArrowRight size={16} /></button>
          </form>
        </section>
      )}
      {!isTechnician && booking.review && <Notice tone="success">Your review has been submitted. A booking can receive only one customer review.</Notice>}
    </div>
  );
}

function CostLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className={`cost-line${strong ? " cost-total" : ""}`}><span>{label}</span><strong>{value}</strong></div>;
}
