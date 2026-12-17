import { ListingStatus, Prisma, UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { env } from "../config/env.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { distanceKm, approximateCoordinate } from "../utils/distance.js";
import { AppError } from "../utils/errors.js";
import { sendData, sendList } from "../utils/response.js";

const router = Router();

const searchSchema = z
  .object({
    categoryId: z.string().optional(),
    subcategoryId: z.string().optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    locality: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    radiusKm: z.coerce.number().min(1).max(100).default(25),
    minRating: z.coerce.number().min(0).max(5).default(0),
    availability: z.enum(["any", "scheduled"]).default("any"),
    sort: z.enum(["distance", "rating", "experience"]).default("distance"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine((value) => (value.lat === undefined) === (value.lng === undefined), {
    message: "Latitude and longitude must be supplied together.",
  })
  .refine((value) => value.lat !== undefined || Boolean(value.locality || value.city), {
    message: "Enter a locality or choose your current location.",
  });

router.get("/search", async (req, res) => {
  const query = searchSchema.parse(req.query);
  const geoSearch = query.lat !== undefined && query.lng !== undefined;
  const areaWhere: Prisma.TechnicianServiceAreaWhereInput = {};

  if (query.city && !geoSearch) {
    areaWhere.city = { contains: query.city, mode: "insensitive" };
  }
  if (query.locality && !geoSearch) {
    areaWhere.locality = { contains: query.locality, mode: "insensitive" };
  }
  if (geoSearch) {
    const latDelta = query.radiusKm / 110.574;
    const longitudeScale = Math.max(Math.cos((query.lat! * Math.PI) / 180), 0.01);
    const lngDelta = query.radiusKm / (111.32 * longitudeScale);
    areaWhere.latitude = {
      gte: Math.max(-90, query.lat! - latDelta),
      lte: Math.min(90, query.lat! + latDelta),
    };
    areaWhere.longitude = {
      gte: Math.max(-180, query.lng! - lngDelta),
      lte: Math.min(180, query.lng! + lngDelta),
    };
    if (env.POSTGIS_ENABLED) {
      const spatialMatches = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT a.id
        FROM technician_service_areas AS a
        INNER JOIN technician_profiles AS p ON p.id = a."technicianId"
        WHERE a.location IS NOT NULL
          AND ST_DWithin(
            a.location,
            ST_SetSRID(ST_MakePoint(${query.lng!}, ${query.lat!}), 4326)::geography,
            LEAST(a."radiusKm", p."serviceRadiusKm") * 1000
          )
          AND ST_DWithin(
            a.location,
            ST_SetSRID(ST_MakePoint(${query.lng!}, ${query.lat!}), 4326)::geography,
            ${query.radiusKm} * 1000
          )
      `;
      areaWhere.id = { in: spatialMatches.map((match) => match.id) };
    }
  }

  const servicesWhere: Prisma.TechnicianServiceWhereInput = {
    subcategory: {
      isActive: true,
      ...(query.subcategoryId ? { id: query.subcategoryId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      category: { isActive: true },
    },
  };

  const profiles = await prisma.technicianProfile.findMany({
    where: {
      listingStatus: ListingStatus.APPROVED,
      user: { accountStatus: "ACTIVE" },
      services: { some: servicesWhere },
      serviceAreas: { some: areaWhere },
      ...(query.availability === "scheduled"
        ? { availability: { some: { isAvailable: true } } }
        : {}),
    },
    include: {
      user: { select: { name: true, phone: true } },
      services: {
        where: servicesWhere,
        include: {
          subcategory: {
            select: { id: true, name: true, category: { select: { id: true, name: true } } },
          },
        },
      },
      serviceAreas: { where: areaWhere },
      availability: { where: { isAvailable: true }, select: { dayOfWeek: true, startTime: true, endTime: true } },
      reviews: { where: { status: "APPROVED" }, select: { rating: true } },
    },
  });

  const results = profiles
    .map((profile) => {
      const distances = geoSearch
        ? profile.serviceAreas
            .filter((area) => area.latitude !== null && area.longitude !== null)
            .map((area) => ({
              area,
              distance: distanceKm(query.lat!, query.lng!, area.latitude!, area.longitude!),
            }))
            .filter(
              ({ area, distance }) =>
                distance <= Math.min(query.radiusKm, area.radiusKm, profile.serviceRadiusKm),
            )
        : profile.serviceAreas.map((area) => ({ area, distance: null as number | null }));

      if (distances.length === 0) return null;
      const ratings = profile.reviews.map((review) => review.rating);
      const averageRating =
        ratings.length > 0
          ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length
          : null;
      const approximateDistance =
        geoSearch
          ? Math.min(...distances.map((item) => item.distance ?? Number.POSITIVE_INFINITY))
          : null;
      return {
        id: profile.id,
        businessName: profile.businessName,
        description: profile.description,
        experienceYears: profile.experienceYears,
        profileImageUrl: profile.profileImageUrl,
        publicPhone: profile.publicPhone ? profile.user.phone : null,
        rating: averageRating === null ? null : Number(averageRating.toFixed(1)),
        reviewCount: ratings.length,
        distanceKm: approximateDistance === null ? null : Number(approximateDistance.toFixed(1)),
        serviceLocalities: [...new Set(distances.map(({ area }) => `${area.locality}, ${area.city}`))],
        approximateLocations: distances.flatMap(({ area }) =>
          area.latitude !== null && area.longitude !== null
            ? [{ lat: approximateCoordinate(area.latitude), lng: approximateCoordinate(area.longitude) }]
            : [],
        ),
        hasAvailabilitySchedule: profile.availability.length > 0,
        services: profile.services.map((service) => ({
          id: service.subcategory.id,
          name: service.subcategory.name,
          categoryId: service.subcategory.category.id,
          categoryName: service.subcategory.category.name,
          startingPrice: service.startingPrice?.toString() ?? null,
        })),
      };
    })
    .filter((profile): profile is NonNullable<typeof profile> => profile !== null)
    .filter((profile) => (profile.rating ?? 0) >= query.minRating);

  results.sort((left, right) => {
    if (query.sort === "rating") {
      if (left.rating === null) return right.rating === null ? 0 : 1;
      if (right.rating === null) return -1;
      return left.rating - right.rating;
    }
    if (query.sort === "experience") {
      return left.experienceYears - right.experienceYears;
    }
    return (left.distanceKm ?? Number.POSITIVE_INFINITY) - (right.distanceKm ?? Number.POSITIVE_INFINITY);
  });

  const total = results.length;
  const start = (query.page - 1) * query.pageSize;
  return sendList(res, results.slice(start, start + query.pageSize), query.page, query.pageSize, total);
});

router.get("/:technicianId/reviews", async (req, res) => {
  const page = z.coerce.number().int().min(1).default(1).parse(req.query.page);
  const pageSize = z.coerce.number().int().min(1).max(50).default(10).parse(req.query.pageSize);
  const where = { technicianId: req.params.technicianId, status: "APPROVED" as const };
  const [reviews, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        rating: true,
        reviewText: true,
        createdAt: true,
        customer: { select: { name: true } },
      },
    }),
    prisma.review.count({ where }),
  ]);
  return sendList(res, reviews, page, pageSize, total);
});

router.get("/:technicianId", async (req, res) => {
  const profile = await prisma.technicianProfile.findFirst({
    where: {
      id: req.params.technicianId,
      listingStatus: ListingStatus.APPROVED,
      user: { accountStatus: "ACTIVE" },
    },
    include: {
      user: { select: { name: true, phone: true } },
      services: {
        include: {
          subcategory: {
            select: { id: true, name: true, category: { select: { id: true, name: true } } },
          },
        },
      },
      serviceAreas: { select: { locality: true, city: true } },
      availability: {
        where: { isAvailable: true },
        select: { dayOfWeek: true, startTime: true, endTime: true },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      },
      reviews: { where: { status: "APPROVED" }, select: { rating: true } },
    },
  });
  if (!profile) throw new AppError(404, "NOT_FOUND", "This technician listing is not available.");

  const ratings = profile.reviews.map((review) => review.rating);
  return sendData(res, {
    id: profile.id,
    businessName: profile.businessName,
    description: profile.description,
    experienceYears: profile.experienceYears,
    profileImageUrl: profile.profileImageUrl,
    contactName: profile.user.name,
    publicPhone: profile.publicPhone ? profile.user.phone : null,
    rating: ratings.length
      ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1))
      : null,
    reviewCount: ratings.length,
    services: profile.services.map((service) => ({
      id: service.subcategory.id,
      name: service.subcategory.name,
      categoryName: service.subcategory.category.name,
      startingPrice: service.startingPrice?.toString() ?? null,
    })),
    serviceAreas: profile.serviceAreas,
    availability: profile.availability,
  });
});

router.post("/:technicianId/reports", requireAuth, requireRole(UserRole.CUSTOMER), async (req, res) => {
  const technicianId = z.string().min(1).parse(req.params.technicianId);
  const input = z.object({ reason: z.string().trim().min(10).max(1000) }).parse(req.body);
  const technician = await prisma.technicianProfile.findUnique({
    where: { id: technicianId },
    select: { id: true },
  });
  if (!technician) throw new AppError(404, "NOT_FOUND", "This technician listing is not available.");
  const report = await prisma.contentReport.create({
    data: {
      reporterId: req.user!.id,
      targetType: "TECHNICIAN",
      targetId: technician.id,
      reason: input.reason,
    },
    select: { id: true, status: true, createdAt: true },
  });
  return sendData(res, report, 201);
});

export default router;
