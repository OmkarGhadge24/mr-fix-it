import {
  AccountStatus,
  BookingStatus,
  ListingStatus,
  Prisma,
  ReportStatus,
  ReviewStatus,
  UserRole,
} from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AppError } from "../utils/errors.js";
import { sendData, sendList } from "../utils/response.js";

const router = Router();
const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

router.use(requireAuth, requireRole(UserRole.ADMIN));

router.get("/dashboard", async (_req, res) => {
  const [customers, technicians, pendingTechnicians, bookings, byStatus, recentBookings] =
    await prisma.$transaction([
      prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      prisma.technicianProfile.count(),
      prisma.technicianProfile.count({ where: { listingStatus: ListingStatus.PENDING } }),
      prisma.booking.count(),
      prisma.booking.groupBy({
        by: ["status"],
        _count: { _all: true },
        orderBy: { status: "asc" },
      }),
      prisma.booking.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          createdAt: true,
          customer: { select: { name: true } },
          technician: { select: { businessName: true } },
          subcategory: { select: { name: true } },
        },
      }),
    ]);
  return sendData(res, {
    counts: { customers, technicians, pendingTechnicians, bookings },
    bookingsByStatus: byStatus.map(({ status, _count }) => {
      const count = typeof _count === "object" && _count !== null ? _count._all : undefined;
      if (typeof count !== "number") {
        throw new Error("Booking status aggregation did not return a total count.");
      }
      return { status, count };
    }),
    recentBookings,
  });
});

router.get("/technicians/pending", async (req, res) => {
  const { page, pageSize } = pagination.parse(req.query);
  const where = { listingStatus: ListingStatus.PENDING };
  const [profiles, total] = await prisma.$transaction([
    prisma.technicianProfile.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "asc" },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } },
        services: { include: { subcategory: { include: { category: true } } } },
        serviceAreas: true,
        availability: true,
        verificationReviewedBy: { select: { name: true } },
      },
    }),
    prisma.technicianProfile.count({ where }),
  ]);
  return sendList(
    res,
    profiles.map((profile) => ({ ...profile, verificationStatus: profile.listingStatus })),
    page,
    pageSize,
    total,
  );
});

router.patch("/technicians/:technicianId/review", async (req, res) => {
  const input = z.object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    note: z.string().trim().max(800).optional().nullable(),
  }).parse(req.body);
  const profile = await prisma.technicianProfile.findUnique({
    where: { id: req.params.technicianId },
    include: { services: true, serviceAreas: true },
  });
  if (!profile) throw new AppError(404, "NOT_FOUND", "That technician profile was not found.");
  if (input.decision === "APPROVED" && (!profile.services.length || !profile.serviceAreas.length)) {
    throw new AppError(409, "PROFILE_INCOMPLETE", "Add at least one service and one service area before approval.");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const reviewedAt = new Date();
    const profileUpdate = await tx.technicianProfile.update({
      where: { id: profile.id },
      data: {
        listingStatus: input.decision as ListingStatus,
        listingNote: input.note ?? null,
        verificationReviewedAt: reviewedAt,
        verificationReviewedById: req.user!.id,
      },
      select: {
        id: true,
        businessName: true,
        listingStatus: true,
        listingNote: true,
        verificationSubmittedAt: true,
        verificationReviewedAt: true,
        verificationReviewedBy: { select: { name: true } },
      },
    });
    await tx.technicianVerificationReview.create({
      data: {
        technicianId: profile.id,
        reviewerId: req.user!.id,
        status: input.decision as ListingStatus,
        note: input.note ?? null,
      },
    });
    return profileUpdate;
  });
  return sendData(res, { ...updated, verificationStatus: updated.listingStatus });
});

router.get("/users", async (req, res) => {
  const query = pagination.extend({
    role: z.nativeEnum(UserRole).optional(),
    status: z.nativeEnum(AccountStatus).optional(),
    search: z.string().trim().max(100).optional(),
  }).parse(req.query);
  const where: Prisma.UserWhereInput = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.status ? { accountStatus: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { email: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        accountStatus: true,
        createdAt: true,
        technicianProfile: { select: { businessName: true, listingStatus: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  return sendList(
    res,
    users.map((user) => ({
      ...user,
      technicianProfile: user.technicianProfile
        ? {
            ...user.technicianProfile,
            verificationStatus: user.technicianProfile.listingStatus,
          }
        : null,
    })),
    query.page,
    query.pageSize,
    total,
  );
});

router.patch("/users/:userId/status", async (req, res) => {
  const input = z.object({ status: z.nativeEnum(AccountStatus) }).parse(req.body);
  if (req.params.userId === req.user!.id && input.status === AccountStatus.SUSPENDED) {
    throw new AppError(400, "CANNOT_SUSPEND_SELF", "You cannot suspend your own admin account.");
  }
  const user = await prisma.user.update({
    where: { id: req.params.userId },
    data: { accountStatus: input.status },
    select: { id: true, name: true, email: true, role: true, accountStatus: true },
  });
  return sendData(res, user);
});

router.get("/bookings", async (req, res) => {
  const query = pagination.extend({
    status: z.nativeEnum(BookingStatus).optional(),
  }).parse(req.query);
  const where: Prisma.BookingWhereInput = query.status
    ? { status: query.status }
    : {};
  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        technician: { select: { id: true, businessName: true } },
        subcategory: { select: { name: true, category: { select: { name: true } } } },
        quotation: true,
        finalCharges: true,
      },
    }),
    prisma.booking.count({ where }),
  ]);
  return sendList(res, bookings, query.page, query.pageSize, total);
});

router.get("/categories", async (_req, res) => {
  const categories = await prisma.serviceCategory.findMany({
    orderBy: { name: "asc" },
    include: { subcategories: { orderBy: { name: "asc" } } },
  });
  return sendData(res, categories);
});

router.post("/categories", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
    description: z.string().trim().min(5).max(500),
  }).parse(req.body);
  const category = await prisma.serviceCategory.create({ data: input });
  return sendData(res, category, 201);
});

router.patch("/categories/:categoryId", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/).optional(),
    description: z.string().trim().min(5).max(500).optional(),
    isActive: z.boolean().optional(),
  }).refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one category field to update.",
  }).parse(req.body);
  const category = await prisma.serviceCategory.update({
    where: { id: req.params.categoryId },
    data: input,
  });
  return sendData(res, category);
});

router.post("/categories/:categoryId/subcategories", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  }).parse(req.body);
  const category = await prisma.serviceCategory.findUnique({
    where: { id: req.params.categoryId },
    select: { id: true },
  });
  if (!category) throw new AppError(404, "NOT_FOUND", "That category was not found.");
  const subcategory = await prisma.serviceSubcategory.create({
    data: { ...input, categoryId: category.id },
  });
  return sendData(res, subcategory, 201);
});

router.patch("/subcategories/:subcategoryId", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/).optional(),
    isActive: z.boolean().optional(),
  }).refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one subcategory field to update.",
  }).parse(req.body);
  const subcategory = await prisma.serviceSubcategory.update({
    where: { id: req.params.subcategoryId },
    data: input,
  });
  return sendData(res, subcategory);
});

router.get("/reviews", async (req, res) => {
  const query = pagination.extend({
    status: z.nativeEnum(ReviewStatus).optional(),
  }).parse(req.query);
  const where = query.status ? { status: query.status } : {};
  const [reviews, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { name: true, email: true } },
        technician: { select: { businessName: true } },
        booking: { select: { id: true, status: true } },
      },
    }),
    prisma.review.count({ where }),
  ]);
  return sendList(res, reviews, query.page, query.pageSize, total);
});

router.patch("/reviews/:reviewId", async (req, res) => {
  const input = z.object({ status: z.nativeEnum(ReviewStatus) }).parse(req.body);
  const review = await prisma.review.update({
    where: { id: req.params.reviewId },
    data: { status: input.status },
  });
  return sendData(res, review);
});

router.get("/reports", async (req, res) => {
  const query = pagination.extend({
    status: z.nativeEnum(ReportStatus).optional(),
  }).parse(req.query);
  const where = query.status ? { status: query.status } : {};
  const [reports, total] = await prisma.$transaction([
    prisma.contentReport.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      orderBy: { createdAt: "desc" },
      include: { reporter: { select: { name: true, email: true } } },
    }),
    prisma.contentReport.count({ where }),
  ]);
  return sendList(res, reports, query.page, query.pageSize, total);
});

router.patch("/reports/:reportId", async (req, res) => {
  const input = z.object({ status: z.nativeEnum(ReportStatus) }).parse(req.body);
  const report = await prisma.contentReport.update({
    where: { id: req.params.reportId },
    data: { status: input.status },
  });
  return sendData(res, report);
});

export default router;
