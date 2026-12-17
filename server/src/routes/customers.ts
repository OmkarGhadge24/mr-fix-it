import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AppError } from "../utils/errors.js";
import { sendData } from "../utils/response.js";
import { UserRole } from "@prisma/client";

const router = Router();
const addressInput = z.object({
  label: z.string().trim().min(1).max(40),
  addressText: z.string().trim().min(5).max(300),
  locality: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(100),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  isDefault: z.boolean().default(false),
});
const addressSchema = addressInput.refine((value) => (value.latitude === null || value.latitude === undefined) === (value.longitude === null || value.longitude === undefined), {
  message: "Latitude and longitude must be supplied together.",
});

router.use(requireAuth);

router.get("/me", async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.user!.id },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  });
  return sendData(res, user);
});

router.patch("/me", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
  }).refine((value) => value.name !== undefined || value.phone !== undefined, {
    message: "Provide at least one profile field to update.",
  }).parse(req.body);
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: input,
    select: { id: true, name: true, email: true, phone: true, role: true },
  });
  return sendData(res, user);
});

router.get("/me/addresses", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const addresses = await prisma.customerAddress.findMany({
    where: { customerId: req.user!.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  return sendData(res, addresses);
});

router.post("/me/addresses", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const input = addressSchema.parse(req.body);
  const address = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.customerAddress.updateMany({
        where: { customerId: req.user!.id, isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.customerAddress.create({
      data: { ...input, customerId: req.user!.id },
    });
  });
  return sendData(res, address, 201);
});

router.patch("/me/addresses/:addressId", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const addressId = z.string().min(1).parse(req.params.addressId);
  const input = addressInput.partial().refine(
    (value) => (value.latitude == null) === (value.longitude == null),
    { message: "Latitude and longitude must be supplied together." },
  ).parse(req.body);
  const address = await prisma.customerAddress.findFirst({
    where: { id: addressId, customerId: req.user!.id },
    select: { id: true },
  });
  if (!address) throw new AppError(404, "NOT_FOUND", "That saved address was not found.");
  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.customerAddress.updateMany({
        where: { customerId: req.user!.id, isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.customerAddress.update({ where: { id: address.id }, data: input });
  });
  return sendData(res, updated);
});

router.delete("/me/addresses/:addressId", requireRole(UserRole.CUSTOMER), async (req, res) => {
  const addressId = z.string().min(1).parse(req.params.addressId);
  const deleted = await prisma.customerAddress.deleteMany({
    where: { id: addressId, customerId: req.user!.id },
  });
  if (deleted.count === 0) throw new AppError(404, "NOT_FOUND", "That saved address was not found.");
  return sendData(res, { deleted: true });
});

export default router;
