import { AccountStatus, ListingStatus, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { clearSessionCookie, issueSession, setSessionCookie } from "../middleware/auth.js";
import { AppError } from "../utils/errors.js";
import { sendData } from "../utils/response.js";

const router = Router();
const passwordSchema = z.string().min(10).max(128);
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());

const customerRegistration = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  password: passwordSchema,
  phone: z.string().trim().max(30).optional(),
});

const technicianRegistration = customerRegistration.extend({
  businessName: z.string().trim().min(2).max(120),
  description: z.string().trim().min(20).max(1200),
  experienceYears: z.number().int().min(0).max(60),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

function publicUser(user: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
}

router.post("/register", async (req, res) => {
  const input = customerRegistration.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone || null,
      passwordHash,
      role: UserRole.CUSTOMER,
    },
  });
  setSessionCookie(res, issueSession(user));
  return sendData(res, { user: publicUser(user) }, 201);
});

router.post("/register/technician", async (req, res) => {
  const input = technicianRegistration.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone || null,
        passwordHash,
        role: UserRole.TECHNICIAN,
      },
    });
    await tx.technicianProfile.create({
      data: {
        userId: created.id,
        businessName: input.businessName,
        description: input.description,
        experienceYears: input.experienceYears,
        listingStatus: ListingStatus.PENDING,
        verificationSubmittedAt: new Date(),
      },
    });
    return created;
  });
  setSessionCookie(res, issueSession(user));
  return sendData(res, { user: publicUser(user) }, 201);
});

router.post("/login", async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const matches = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
  if (!user || !matches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }
  if (user.accountStatus !== AccountStatus.ACTIVE) {
    throw new AppError(403, "ACCOUNT_SUSPENDED", "This account is currently suspended.");
  }
  setSessionCookie(res, issueSession(user));
  return sendData(res, { user: publicUser(user) });
});

router.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  return sendData(res, { loggedOut: true });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      accountStatus: true,
      technicianProfile: {
        select: {
          id: true,
          businessName: true,
          listingStatus: true,
          verificationSubmittedAt: true,
          verificationReviewedAt: true,
          verificationReviewedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
    throw new AppError(401, "INVALID_SESSION", "Sign in again to continue.");
  }
  return sendData(res, {
    user: {
      ...user,
      technicianProfile: user.technicianProfile
        ? {
            ...user.technicianProfile,
            verificationStatus: user.technicianProfile.listingStatus,
          }
        : null,
    },
  });
});

export default router;
