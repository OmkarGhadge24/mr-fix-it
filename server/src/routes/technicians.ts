import { ListingStatus, Prisma, UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AppError } from "../utils/errors.js";
import { sendData } from "../utils/response.js";

const router = Router();
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

router.use("/me", requireAuth, requireRole(UserRole.TECHNICIAN));

router.get("/me/profile", async (req, res) => {
  const profile = await prisma.technicianProfile.findUnique({
    where: { userId: req.user!.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      services: { include: { subcategory: { include: { category: true } } } },
      serviceAreas: true,
      availability: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
      verificationReviews: {
        orderBy: { createdAt: "desc" },
        include: { reviewer: { select: { name: true } } },
      },
      verificationReviewedBy: { select: { name: true } },
    },
  });
  if (!profile) throw new AppError(404, "PROFILE_NOT_FOUND", "Create a technician profile to continue.");
  return sendData(res, {
    ...profile,
    verificationStatus: profile.listingStatus,
  });
});

router.patch("/me/profile", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    businessName: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(20).max(1200).optional(),
    experienceYears: z.number().int().min(0).max(60).optional(),
    publicPhone: z.boolean().optional(),
    serviceRadiusKm: z.number().min(1).max(100).optional(),
    profileImageUrl: z.string().url().max(500).nullable().optional(),
  }).refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one profile field to update.",
  }).parse(req.body);
  const { name, phone, ...profileInput } = input;
  const updated = await prisma.$transaction(async (tx) => {
    if (name !== undefined || phone !== undefined) {
      await tx.user.update({
        where: { id: req.user!.id },
        data: { ...(name !== undefined ? { name } : {}), ...(phone !== undefined ? { phone } : {}) },
      });
    }
    const profile = await tx.technicianProfile.update({
      where: { userId: req.user!.id },
      data: {
        ...profileInput,
        ...(Object.keys(profileInput).length > 0 && {
          listingStatus: ListingStatus.PENDING,
          listingNote: null,
          verificationSubmittedAt: new Date(),
          verificationReviewedAt: null,
          verificationReviewedById: null,
        }),
      },
    });
    return profile;
  });
  return sendData(res, updated);
});

router.put("/me/services", async (req, res) => {
  const input = z.object({
    services: z.array(z.object({
      subcategoryId: z.string().min(1),
      startingPrice: z.number().min(0).max(10000000).optional().nullable(),
      notes: z.string().trim().max(300).optional().nullable(),
    })).max(100),
  }).parse(req.body);
  const ids = input.services.map((service) => service.subcategoryId);
  if (new Set(ids).size !== ids.length) {
    throw new AppError(400, "DUPLICATE_SERVICE", "A service can only be listed once.");
  }
  const validCount = await prisma.serviceSubcategory.count({
    where: { id: { in: ids }, isActive: true, category: { isActive: true } },
  });
  if (validCount !== ids.length) {
    throw new AppError(400, "INVALID_SERVICE", "One or more selected services are not available.");
  }
  const profile = await prisma.technicianProfile.findUniqueOrThrow({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  await prisma.$transaction([
    prisma.technicianService.deleteMany({ where: { technicianId: profile.id } }),
    ...(input.services.length
      ? [prisma.technicianService.createMany({
          data: input.services.map((service) => ({
            technicianId: profile.id,
            subcategoryId: service.subcategoryId,
            startingPrice: service.startingPrice === null || service.startingPrice === undefined
              ? null
              : new Prisma.Decimal(service.startingPrice),
            notes: service.notes ?? null,
          })),
        })]
      : []),
    prisma.technicianProfile.update({
      where: { id: profile.id },
      data: {
        listingStatus: ListingStatus.PENDING,
        listingNote: null,
        verificationSubmittedAt: new Date(),
        verificationReviewedAt: null,
        verificationReviewedById: null,
      },
    }),
  ]);
  return sendData(res, { saved: input.services.length });
});

router.get("/me/areas", async (req, res) => {
  const profile = await prisma.technicianProfile.findUniqueOrThrow({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  const areas = await prisma.technicianServiceArea.findMany({
    where: { technicianId: profile.id },
    orderBy: [{ city: "asc" }, { locality: "asc" }],
  });
  return sendData(res, areas);
});

router.post("/me/areas", async (req, res) => {
  const input = z.object({
    locality: z.string().trim().min(1).max(100),
    city: z.string().trim().min(1).max(100),
    latitude: z.number().min(-90).max(90).optional().nullable(),
    longitude: z.number().min(-180).max(180).optional().nullable(),
    radiusKm: z.number().min(1).max(100).default(15),
  }).refine((value) => (value.latitude == null) === (value.longitude == null), {
    message: "Latitude and longitude must be supplied together.",
  }).parse(req.body);
  const profile = await prisma.technicianProfile.findUniqueOrThrow({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  const area = await prisma.$transaction(async (tx) => {
    const created = await tx.technicianServiceArea.create({
      data: { ...input, technicianId: profile.id },
    });
    await tx.technicianProfile.update({
      where: { id: profile.id },
      data: {
        listingStatus: ListingStatus.PENDING,
        listingNote: null,
        verificationSubmittedAt: new Date(),
        verificationReviewedAt: null,
        verificationReviewedById: null,
      },
    });
    return created;
  });
  return sendData(res, area, 201);
});

router.delete("/me/areas/:areaId", async (req, res) => {
  const profile = await prisma.technicianProfile.findUniqueOrThrow({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  const result = await prisma.$transaction(async (tx) => {
    const deleted = await tx.technicianServiceArea.deleteMany({
      where: { id: req.params.areaId, technicianId: profile.id },
    });
    if (deleted.count === 0) {
      throw new AppError(404, "NOT_FOUND", "That service area was not found.");
    }
    await tx.technicianProfile.update({
      where: { id: profile.id },
      data: {
        listingStatus: ListingStatus.PENDING,
        listingNote: null,
        verificationSubmittedAt: new Date(),
        verificationReviewedAt: null,
        verificationReviewedById: null,
      },
    });
    return deleted;
  });
  return sendData(res, { deleted: true });
});

router.get("/me/availability", async (req, res) => {
  const profile = await prisma.technicianProfile.findUniqueOrThrow({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  const hours = await prisma.technicianAvailability.findMany({
    where: { technicianId: profile.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  return sendData(res, hours);
});

router.put("/me/availability", async (req, res) => {
  const input = z.object({
    availability: z.array(z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      startTime: z.string().regex(timePattern),
      endTime: z.string().regex(timePattern),
      isAvailable: z.boolean().default(true),
    }).refine((value) => value.startTime < value.endTime, {
      message: "End time must be after start time.",
    })).max(70),
  }).parse(req.body);
  const uniqueness = input.availability.map((item) => `${item.dayOfWeek}-${item.startTime}`);
  if (new Set(uniqueness).size !== uniqueness.length) {
    throw new AppError(400, "DUPLICATE_AVAILABILITY", "Remove duplicate availability periods.");
  }
  const profile = await prisma.technicianProfile.findUniqueOrThrow({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  await prisma.$transaction([
    prisma.technicianAvailability.deleteMany({ where: { technicianId: profile.id } }),
    ...(input.availability.length
      ? [prisma.technicianAvailability.createMany({
          data: input.availability.map((item) => ({ ...item, technicianId: profile.id })),
        })]
      : []),
  ]);
  return sendData(res, { saved: input.availability.length, timeZone: "UTC" });
});

export default router;
