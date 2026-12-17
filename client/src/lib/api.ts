export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiOptions = Omit<RequestInit, "body"> & { body?: unknown };
const API_BASE_URL = (import.meta.env.VITE_API_URL || "/api/v1").replace(/\/$/, "");

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  let payload: { data?: T; error?: { code?: string; message?: string } } | null;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("The server returned an invalid JSON response.", response.status, "INVALID_RESPONSE");
  }
  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message ?? "The request could not be completed.",
      response.status,
      payload?.error?.code ?? "REQUEST_FAILED",
    );
  }
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, "data") || payload.data === undefined) {
    throw new ApiError("The server response did not contain data.", response.status, "INVALID_RESPONSE");
  }
  return payload.data;
}

export interface ListResponse<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; pageCount: number };
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "TECHNICIAN" | "ADMIN";
  accountStatus?: "ACTIVE" | "SUSPENDED";
  technicianProfile?: {
    id: string;
    businessName: string;
    listingStatus: "PENDING" | "APPROVED" | "REJECTED";
    verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive?: boolean;
  subcategories: Array<{ id: string; name: string; slug: string; isActive?: boolean }>;
}

export interface TechnicianResult {
  id: string;
  businessName: string;
  description: string;
  experienceYears: number;
  profileImageUrl: string | null;
  publicPhone: string | null;
  rating: number | null;
  reviewCount: number;
  distanceKm: number | null;
  serviceLocalities: string[];
  approximateLocations: Array<{ lat: number; lng: number }>;
  hasAvailabilitySchedule: boolean;
  services: Array<{
    id: string;
    name: string;
    categoryId: string;
    categoryName: string;
    startingPrice: string | null;
  }>;
}

export interface Address {
  id: string;
  label: string;
  addressText: string;
  locality: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
}

export interface Quotation {
  id: string;
  inspectionAmount: string;
  labourAmount: string;
  partsAmount: string;
  otherAmount: string;
  otherDescription: string | null;
  estimatedTotal: string;
  notes: string | null;
  validUntil: string | null;
  createdAt: string;
}

export interface QuotationRevision {
  id: string;
  version: number;
  inspectionAmount: string;
  labourAmount: string;
  partsAmount: string;
  otherAmount: string;
  otherDescription: string | null;
  estimatedTotal: string;
  notes: string | null;
  validUntil: string | null;
  submittedAt: string;
  decisionStatus: "PENDING" | "APPROVED" | "REJECTED";
  decisionAt: string | null;
  customerResponse: string | null;
  submittedBy: { name: string };
  decidedBy: { name: string } | null;
}

export interface QuotationDetail extends Quotation {
  currentRevision: QuotationRevision | null;
  revisions: QuotationRevision[];
}

export interface FinalCharges {
  id: string;
  labourAmount: string;
  partsAmount: string;
  otherAmount: string;
  otherDescription: string | null;
  finalTotal: string;
  paymentMethod: string | null;
  markedPaid: boolean;
  recordedAt: string;
}

export interface Booking {
  id: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "ON_THE_WAY" | "IN_PROGRESS" | "COMPLETED";
  addressText: string;
  locality: string;
  city: string;
  issueDescription: string;
  preferredAt: string;
  createdAt: string;
  customer: { id: string; name: string };
  technician: { id: string; businessName: string };
  subcategory: { id: string; name: string };
  quotation: Quotation | null;
  finalCharges: FinalCharges | null;
  review?: { id: string } | null;
}

export interface TechnicianProfile {
  id: string;
  businessName: string;
  description: string;
  experienceYears: number;
  profileImageUrl: string | null;
  publicPhone: string | null;
  rating: number | null;
  reviewCount: number;
  contactName: string;
  services: Array<{
    id: string;
    name: string;
    categoryName: string;
    startingPrice: string | null;
  }>;
  serviceAreas: Array<{ locality: string; city: string }>;
  availability: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
}
