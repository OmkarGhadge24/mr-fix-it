import { BookingStatus, UserRole } from "@prisma/client";
import { AppError } from "../utils/errors.js";
import { distanceKm } from "../utils/distance.js";

const transitions: Record<BookingStatus, BookingStatus[]> = {
  PENDING: [BookingStatus.ACCEPTED, BookingStatus.REJECTED, BookingStatus.CANCELLED],
  ACCEPTED: [BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED],
  REJECTED: [],
  CANCELLED: [],
  ON_THE_WAY: [BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED],
  IN_PROGRESS: [BookingStatus.CANCELLED, BookingStatus.COMPLETED],
  COMPLETED: [],
};

interface BookingLocation {
  locality: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
}

interface TechnicianServiceArea extends BookingLocation {
  radiusKm: number;
}

function normalizedLocationPart(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function sameCoverageCity(customerCity: string, technicianCity: string): boolean {
  const normalizeCity = (city: string) => {
    const normalized = normalizedLocationPart(city);
    return ["mumbai", "navi mumbai", "thane"].includes(normalized)
      ? "mumbai metropolitan region"
      : normalized;
  };
  return normalizeCity(customerCity) === normalizeCity(technicianCity);
}

export function isBookingLocationCovered(
  address: BookingLocation,
  serviceAreas: TechnicianServiceArea[],
  technicianServiceRadiusKm: number,
): boolean {
  return serviceAreas.some((area) => {
    if (sameCoverageCity(area.city, address.city)) return true;
    if (
      address.latitude === null ||
      address.longitude === null ||
      area.latitude === null ||
      area.longitude === null
    ) {
      return false;
    }
    return (
      distanceKm(address.latitude, address.longitude, area.latitude, area.longitude) <=
      Math.min(area.radiusKm, technicianServiceRadiusKm)
    );
  });
}

export function assertBookingTransition(
  current: BookingStatus,
  next: BookingStatus,
  actorRole: UserRole,
  estimateApproved = false,
): void {
  const customerTransitions: BookingStatus[] = [BookingStatus.CANCELLED];
  const technicianTransitions: BookingStatus[] = [
    BookingStatus.ACCEPTED,
    BookingStatus.REJECTED,
    BookingStatus.CANCELLED,
    BookingStatus.ON_THE_WAY,
    BookingStatus.IN_PROGRESS,
    BookingStatus.COMPLETED,
  ];
  const estimateProgressStatuses: BookingStatus[] = [
    BookingStatus.ON_THE_WAY,
    BookingStatus.IN_PROGRESS,
    BookingStatus.COMPLETED,
  ];

  const roleAllows =
    actorRole === UserRole.CUSTOMER
      ? customerTransitions.includes(next)
      : actorRole === UserRole.TECHNICIAN
        ? technicianTransitions.includes(next)
        : false;

  if (!roleAllows || !transitions[current]?.includes(next)) {
    throw new AppError(
      409,
      "INVALID_BOOKING_TRANSITION",
      `A booking cannot move from ${current} to ${next} for this account.`,
    );
  }

  if (
    actorRole === UserRole.TECHNICIAN &&
    estimateProgressStatuses.includes(next) &&
    !estimateApproved
  ) {
    throw new AppError(
      409,
      "ESTIMATE_NOT_APPROVED",
      "The customer must approve the current estimate before this booking can progress.",
    );
  }
}

export function assertEstimateDecisionEligible(
  bookingCustomerId: string,
  actorId: string,
  bookingStatus: BookingStatus,
  decisionStatus: "PENDING" | "APPROVED" | "REJECTED",
): void {
  const activeEstimateStatuses: BookingStatus[] = [
    BookingStatus.ACCEPTED,
    BookingStatus.ON_THE_WAY,
    BookingStatus.IN_PROGRESS,
  ];
  if (bookingCustomerId !== actorId) {
    throw new AppError(403, "FORBIDDEN", "Only the customer on this booking may decide on its estimate.");
  }
  if (!activeEstimateStatuses.includes(bookingStatus)) {
    throw new AppError(409, "ESTIMATE_NOT_AVAILABLE", "An estimate can be decided only while the booking is active.");
  }
  if (decisionStatus !== "PENDING") {
    throw new AppError(409, "ESTIMATE_DECISION_EXISTS", "This estimate revision already has a customer decision.");
  }
}

export function assertReviewEligible(
  status: BookingStatus,
  bookingCustomerId: string,
  actorId: string,
  hasReview: boolean,
): void {
  if (bookingCustomerId !== actorId) {
    throw new AppError(403, "FORBIDDEN", "Only the customer on this booking may review it.");
  }
  if (status !== BookingStatus.COMPLETED) {
    throw new AppError(409, "BOOKING_NOT_COMPLETED", "Reviews are available after a booking is completed.");
  }
  if (hasReview) {
    throw new AppError(409, "REVIEW_EXISTS", "This booking already has a review.");
  }
}
