import { BookingStatus, UserRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  assertBookingTransition,
  assertEstimateDecisionEligible,
  assertReviewEligible,
  isBookingLocationCovered,
} from "./booking-rules.js";
import { sumMoney } from "../utils/money.js";
import { distanceKm } from "../utils/distance.js";

describe("booking lifecycle rules", () => {
  it("allows only valid role-specific transitions", () => {
    expect(() =>
      assertBookingTransition(BookingStatus.PENDING, BookingStatus.ACCEPTED, UserRole.TECHNICIAN),
    ).not.toThrow();
    expect(() =>
      assertBookingTransition(BookingStatus.PENDING, BookingStatus.IN_PROGRESS, UserRole.TECHNICIAN),
    ).toThrow(/cannot move/);
    expect(() =>
      assertBookingTransition(BookingStatus.COMPLETED, BookingStatus.CANCELLED, UserRole.CUSTOMER),
    ).toThrow(/cannot move/);
    expect(() =>
      assertBookingTransition(BookingStatus.PENDING, BookingStatus.REJECTED, UserRole.CUSTOMER),
    ).toThrow(/cannot move/);
  });

  it("requires an approved current estimate before repair progress", () => {
    expect(() =>
      assertBookingTransition(
        BookingStatus.ACCEPTED,
        BookingStatus.ON_THE_WAY,
        UserRole.TECHNICIAN,
        false,
      ),
    ).toThrow(/customer must approve/);
    expect(() =>
      assertBookingTransition(
        BookingStatus.ACCEPTED,
        BookingStatus.ON_THE_WAY,
        UserRole.TECHNICIAN,
        true,
      ),
    ).not.toThrow();
    expect(() =>
      assertBookingTransition(
        BookingStatus.IN_PROGRESS,
        BookingStatus.COMPLETED,
        UserRole.TECHNICIAN,
        false,
      ),
    ).toThrow(/customer must approve/);
  });

  it("allows only the booking customer to decide a pending estimate revision", () => {
    expect(() =>
      assertEstimateDecisionEligible(
        "customer-1",
        "customer-1",
        BookingStatus.ACCEPTED,
        "PENDING",
      ),
    ).not.toThrow();
    expect(() =>
      assertEstimateDecisionEligible(
        "customer-1",
        "customer-2",
        BookingStatus.ACCEPTED,
        "PENDING",
      ),
    ).toThrow(/Only the customer/);
    expect(() =>
      assertEstimateDecisionEligible(
        "customer-1",
        "customer-1",
        BookingStatus.ACCEPTED,
        "APPROVED",
      ),
    ).toThrow(/already has a customer decision/);
  });

  it("allows one review only from the customer after completion", () => {
    expect(() =>
      assertReviewEligible(BookingStatus.COMPLETED, "customer-1", "customer-1", false),
    ).not.toThrow();
    expect(() =>
      assertReviewEligible(BookingStatus.IN_PROGRESS, "customer-1", "customer-1", false),
    ).toThrow(/after a booking is completed/);
    expect(() =>
      assertReviewEligible(BookingStatus.COMPLETED, "customer-1", "customer-2", false),
    ).toThrow(/Only the customer/);
    expect(() =>
      assertReviewEligible(BookingStatus.COMPLETED, "customer-1", "customer-1", true),
    ).toThrow(/already has a review/);
  });
});

describe("money and geographic fallback", () => {
  it("adds amounts in cents instead of accumulating binary floating point errors", () => {
    expect(sumMoney([0.1, 0.2, 10.01])).toBe("10.31");
    expect(() => sumMoney([-1])).toThrow(/non-negative/);
  });

  it("returns zero for the same coordinates and a finite distance for different points", () => {
    expect(distanceKm(0, 0, 0, 0)).toBe(0);
    expect(distanceKm(0, 0, 1, 1)).toBeGreaterThan(100);
  });
});

describe("booking location coverage", () => {
  const vashi = {
    locality: "Vashi",
    city: "Navi Mumbai",
    latitude: 19.0771,
    longitude: 72.9986,
    radiusKm: 15,
  };

  it("allows a request when the customer and technician are in the same city despite a distant pin", () => {
    expect(isBookingLocationCovered({
      locality: "Mankhurd",
      city: "Mumbai",
      latitude: 19.048,
      longitude: 72.931,
    }, [vashi], 30)).toBe(true);
  });

  it("allows addresses across Mumbai, Navi Mumbai, and Thane as one metro coverage area", () => {
    expect(isBookingLocationCovered({
      locality: "Thane West",
      city: "Thane",
      latitude: null,
      longitude: null,
    }, [vashi], 30)).toBe(true);
  });

  it("keeps rejecting addresses in an unrelated city outside the listed service radius", () => {
    expect(isBookingLocationCovered({
      locality: "Vashi",
      city: "Pune",
      latitude: 18.5074,
      longitude: 73.8077,
    }, [vashi], 30)).toBe(false);
  });
});
