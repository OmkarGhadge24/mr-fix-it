import {
  BookingStatus,
  EstimateDecisionStatus,
  ListingStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  assertBookingTransition,
  assertEstimateDecisionEligible,
  assertReviewEligible,
  isBookingLocationCovered,
} from "../domain/booking-rules.js";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { distanceKm } from "../utils/distance.js";
import { AppError } from "../utils/errors.js";
import { sumMoney } from "../utils/money.js";
import { sendData, sendList } from "../utils/response.js";

const router = Router();
const money = z.number().finite().min(0).max(10000000);
const moneyParts = {
  inspectionAmount: money.default(0),
  labourAmount: money.default(0),
  partsAmount: money.default(0),
  otherAmount: money.default(0),
  otherDescription: z.string().trim().max(200).optional().nullable(),
};

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

function isOwner(
  booking: { customerId: string; technician: { userId: string } },
  user: { id: string; role: UserRole },
): boolean {
  return (
    (user.role === UserRole.CUSTOMER && booking.customerId === user.id) ||
    (user.role === UserRole.TECHNICIAN && booking.technician.userId === user.id)
  );
}

router.use(requireAuth);

router.post("/", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const input = z.object({
    technicianId: z.string().min(1),
    subcategoryId: z.string().min(1),
    addressId: z.string().min(1),
    issueDescription: z.string().trim().min(20).max(2000),
    preferredAt: z.string().datetime({ offset: true }).transform((value) => new Date(value)),
  }).parse(req.body);

  if (input.preferredAt.getTime() < Date.now() - 60_000) {
    throw new AppError(400, "INVALID_PREFERRED_DATE", "Choose a future date and time.");
  }

  const [address, technician] = await Promise.all([
    prisma.customerAddress.findFirst({
      where: { id: input.addressId, customerId: req.user!.id },
    }),
    prisma.technicianProfile.findFirst({
      where: {
        id: input.technicianId,
        listingStatus: ListingStatus.APPROVED,
        user: { accountStatus: "ACTIVE" },
        services: { some: { subcategoryId: input.subcategoryId, subcategory: { isActive: true } } },
      },
      include: { serviceAreas: true },
    }),
  ]);
  if (!address) throw new AppError(404, "ADDRESS_NOT_FOUND", "Choose one of your saved service addresses.");
  if (!technician) throw new AppError(404, "TECHNICIAN_NOT_AVAILABLE", "This technician cannot take that service request.");

  if (!isBookingLocationCovered(address, technician.serviceAreas, technician.serviceRadiusKm)) {
    throw new AppError(400, "OUTSIDE_SERVICE_AREA", "That saved address is outside this technician's listed service coverage.");
  }

  const booking = await prisma.$transaction(async (tx) => {
    const created = await tx.booking.create({
      data: {
        customerId: req.user!.id,
        technicianId: technician.id,
        subcategoryId: input.subcategoryId,
        addressId: address.id,
        addressText: address.addressText,
        locality: address.locality,
        city: address.city,
        issueDescription: input.issueDescription,
        preferredAt: input.preferredAt,
        status: BookingStatus.PENDING,
      },
      include: {
        subcategory: { select: { name: true } },
        technician: { select: { businessName: true } },
      },
    });
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: created.id,
        oldStatus: null,
        newStatus: BookingStatus.PENDING,
        changedBy: req.user!.id,
        note: "Request submitted by customer.",
      },
    });
    return created;
  });
  return sendData(res, booking, 201);
});

router.get("/me", async (req, res) => {
  if (req.user!.role === UserRole.ADMIN) {
    throw new AppError(403, "FORBIDDEN", "Use the admin bookings view.");
  }
  const { page, pageSize } = paginationSchema.parse(req.query);
  const profile =
    req.user!.role === UserRole.TECHNICIAN
      ? await prisma.technicianProfile.findUnique({
          where: { userId: req.user!.id },
          select: { id: true },
        })
      : null;
  const where: Prisma.BookingWhereInput =
    req.user!.role === UserRole.CUSTOMER
      ? { customerId: req.user!.id }
      : { technicianId: profile?.id ?? "__missing__" };

  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true } },
        technician: { select: { id: true, businessName: true } },
        subcategory: { select: { id: true, name: true } },
        quotation: {
          include: {
            currentRevision: {
              include: {
                submittedBy: { select: { name: true } },
                decidedBy: { select: { name: true } },
              },
            },
            revisions: {
              orderBy: { version: "desc" },
              include: {
                submittedBy: { select: { name: true } },
                decidedBy: { select: { name: true } },
              },
            },
          },
        },
        finalCharges: true,
        review: { select: { id: true } },
      },
    }),
    prisma.booking.count({ where }),
  ]);
  return sendList(res, bookings, page, pageSize, total);
});

router.get("/:bookingId", async (req, res) => {
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      technician: {
        select: {
          id: true,
          userId: true,
          businessName: true,
          user: { select: { name: true } },
        },
      },
      customer: { select: { id: true, name: true } },
      subcategory: { select: { id: true, name: true, category: { select: { name: true } } } },
      quotation: {
        include: {
          currentRevision: {
            include: {
              submittedBy: { select: { name: true } },
              decidedBy: { select: { name: true } },
            },
          },
          revisions: {
            orderBy: { version: "desc" },
            include: {
              submittedBy: { select: { name: true } },
              decidedBy: { select: { name: true } },
            },
          },
        },
      },
      finalCharges: true,
      review: { select: { id: true, rating: true, reviewText: true, createdAt: true } },
      statusHistory: {
        orderBy: { createdAt: "asc" },
        include: { actor: { select: { name: true, role: true } } },
      },
    },
  });
  if (!booking || !isOwner(booking, req.user!)) {
    throw new AppError(404, "NOT_FOUND", "That booking was not found.");
  }
  return sendData(res, booking);
});

router.patch("/:bookingId/cancel", async (req, res) => {
  const actor = req.user!;
  if (actor.role !== UserRole.CUSTOMER && actor.role !== UserRole.TECHNICIAN) {
    throw new AppError(403, "FORBIDDEN", "Only the customer or technician may cancel a booking.");
  }
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const input = z.object({ reason: z.string().trim().max(500).optional() }).parse(req.body);
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { technician: { select: { userId: true } } },
  });
  if (!booking || !isOwner(booking, actor)) {
    throw new AppError(404, "NOT_FOUND", "That booking was not found.");
  }
  assertBookingTransition(booking.status, BookingStatus.CANCELLED, actor.role);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: { status: BookingStatus.CANCELLED },
    });
    if (changed.count !== 1) {
      throw new AppError(409, "BOOKING_CHANGED", "This booking changed. Refresh and try again.");
    }
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        oldStatus: booking.status,
        newStatus: BookingStatus.CANCELLED,
        changedBy: actor.id,
        note: input.reason ?? "Cancelled by account owner.",
      },
    });
    return tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
  });
  return sendData(res, updated);
});

router.patch("/:bookingId/status", requireRole(UserRole.TECHNICIAN), async (req, res) => {
  const actor = req.user!;
  if (actor.role !== UserRole.TECHNICIAN) {
    throw new AppError(403, "FORBIDDEN", "Only the assigned technician may update this booking.");
  }
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const input = z.object({
    status: z.enum([BookingStatus.ACCEPTED, BookingStatus.REJECTED, BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS]),
    note: z.string().trim().max(500).optional(),
  }).parse(req.body);
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, technician: { userId: actor.id } },
    include: {
      quotation: { include: { currentRevision: true } },
    },
  });
  if (!booking) throw new AppError(404, "NOT_FOUND", "That booking was not found.");
  assertBookingTransition(
    booking.status,
    input.status,
    actor.role,
    booking.quotation?.currentRevision?.decisionStatus === EstimateDecisionStatus.APPROVED,
  );
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: { status: input.status },
    });
    if (changed.count !== 1) {
      throw new AppError(409, "BOOKING_CHANGED", "This booking changed. Refresh and try again.");
    }
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        oldStatus: booking.status,
        newStatus: input.status,
        changedBy: actor.id,
        note: input.note ?? null,
      },
    });
    return tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
  });
  return sendData(res, updated);
});

router.post("/:bookingId/quotation", requireRole(UserRole.TECHNICIAN), async (req, res) => {
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const input = z.object({
    ...moneyParts,
    notes: z.string().trim().max(1200).optional().nullable(),
    validUntil: z.string().datetime({ offset: true }).optional().transform((value) => value ? new Date(value) : null),
  }).parse(req.body);
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      technician: { userId: req.user!.id },
      status: { in: [BookingStatus.ACCEPTED, BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS] },
    },
  });
  if (!booking) throw new AppError(404, "BOOKING_NOT_AVAILABLE", "An estimate can be added after accepting the request.");
  const estimatedTotal = sumMoney([
    input.inspectionAmount,
    input.labourAmount,
    input.partsAmount,
    input.otherAmount,
  ]);
  const quotation = await prisma.$transaction(async (tx) => {
    let current = await tx.quotation.findUnique({
      where: { bookingId: booking.id },
      include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (!current) {
      current = await tx.quotation.create({
        data: {
          bookingId: booking.id,
          ...input,
          estimatedTotal: new Prisma.Decimal(estimatedTotal),
        },
        include: { revisions: true },
      });
    }
    const version = (current.revisions[0]?.version ?? 0) + 1;
    const revision = await tx.quotationRevision.create({
      data: {
        quotationId: current.id,
        version,
        ...input,
        estimatedTotal: new Prisma.Decimal(estimatedTotal),
        submittedById: req.user!.id,
        decisionStatus: EstimateDecisionStatus.PENDING,
      },
    });
    return tx.quotation.update({
      where: { id: current.id },
      data: {
        ...input,
        estimatedTotal: new Prisma.Decimal(estimatedTotal),
        currentRevisionId: revision.id,
      },
      include: { currentRevision: true },
    });
  });
  return sendData(res, quotation, 201);
});

router.patch("/:bookingId/quotation/decision", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const input = z.object({
    decision: z.enum([EstimateDecisionStatus.APPROVED, EstimateDecisionStatus.REJECTED]),
    response: z.string().trim().max(1000).optional().nullable(),
  }).parse(req.body);
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      quotation: { include: { currentRevision: true } },
    },
  });
  if (!booking || !booking.quotation?.currentRevision) {
    throw new AppError(404, "ESTIMATE_NOT_FOUND", "This booking does not have a current estimate.");
  }
  assertEstimateDecisionEligible(
    booking.customerId,
    req.user!.id,
    booking.status,
    booking.quotation.currentRevision.decisionStatus,
  );
  const revisionId = booking.quotation.currentRevision.id;
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.quotationRevision.updateMany({
      where: { id: revisionId, decisionStatus: EstimateDecisionStatus.PENDING },
      data: {
        decisionStatus: input.decision,
        decisionAt: new Date(),
        customerResponse: input.response ?? null,
        decidedById: req.user!.id,
      },
    });
    if (changed.count !== 1) {
      throw new AppError(409, "ESTIMATE_DECISION_CHANGED", "This estimate changed. Refresh and try again.");
    }
    return tx.quotation.findUniqueOrThrow({
      where: { id: booking.quotation!.id },
      include: { currentRevision: true },
    });
  });
  return sendData(res, updated);
});

router.post("/:bookingId/final-charges", requireRole(UserRole.TECHNICIAN), async (req, res) => {
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const input = z.object({
    labourAmount: money.default(0),
    partsAmount: money.default(0),
    otherAmount: money.default(0),
    otherDescription: z.string().trim().max(200).optional().nullable(),
    paymentMethod: z.string().trim().max(50).optional().nullable(),
    markedPaid: z.boolean().default(false),
  }).parse(req.body);
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, technician: { userId: req.user!.id } },
    include: { quotation: { include: { currentRevision: true } } },
  });
  if (!booking) throw new AppError(404, "NOT_FOUND", "That booking was not found.");
  if (booking.status !== BookingStatus.IN_PROGRESS) {
    throw new AppError(409, "BOOKING_NOT_IN_PROGRESS", "Final charges can be recorded only while the repair is in progress.");
  }
  assertBookingTransition(
    booking.status,
    BookingStatus.COMPLETED,
    req.user!.role,
    booking.quotation?.currentRevision?.decisionStatus === EstimateDecisionStatus.APPROVED,
  );
  const finalTotal = sumMoney([input.labourAmount, input.partsAmount, input.otherAmount]);
  const result = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, status: BookingStatus.IN_PROGRESS },
      data: { status: BookingStatus.COMPLETED },
    });
    if (changed.count !== 1) {
      throw new AppError(409, "BOOKING_CHANGED", "This booking changed. Refresh before recording final charges.");
    }
    const charges = await tx.finalCharge.create({
      data: {
        bookingId: booking.id,
        ...input,
        finalTotal: new Prisma.Decimal(finalTotal),
      },
    });
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        oldStatus: BookingStatus.IN_PROGRESS,
        newStatus: BookingStatus.COMPLETED,
        changedBy: req.user!.id,
        note: "Final charges recorded; repair marked complete.",
      },
    });
    const updatedBooking = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
    return { charges, booking: updatedBooking };
  });
  return sendData(res, result, 201);
});

router.post("/:bookingId/review", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const bookingId = z.string().min(1).parse(req.params.bookingId);
  const input = z.object({
    rating: z.number().int().min(1).max(5),
    reviewText: z.string().trim().max(1200).optional().nullable(),
  }).parse(req.body);
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { review: { select: { id: true } } },
  });
  if (!booking) throw new AppError(404, "NOT_FOUND", "That booking was not found.");
  assertReviewEligible(booking.status, booking.customerId, req.user!.id, Boolean(booking.review));
  const review = await prisma.review.create({
    data: {
      bookingId: booking.id,
      customerId: booking.customerId,
      technicianId: booking.technicianId,
      rating: input.rating,
      reviewText: input.reviewText ?? null,
    },
  });
  return sendData(res, review, 201);
});

export default router;
