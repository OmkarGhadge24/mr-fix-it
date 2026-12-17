import { Router } from "express";
import { UserRole } from "@prisma/client";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { sendData } from "../utils/response.js";

const router = Router();

router.get("/", async (_req, res) => {
  const categories = await prisma.serviceCategory.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: {
      subcategories: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true },
      },
    },
  });
  return sendData(res, categories);
});

router.get("/:categoryId/subcategories", async (req, res) => {
  const category = await prisma.serviceCategory.findUnique({
    where: { id: req.params.categoryId },
    select: {
      id: true,
      subcategories: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true },
      },
    },
  });
  return sendData(res, category?.subcategories ?? []);
});

router.get("/admin/all", requireAuth, requireRole(UserRole.ADMIN), async (_req, res) => {
  const categories = await prisma.serviceCategory.findMany({
    orderBy: { name: "asc" },
    include: { subcategories: { orderBy: { name: "asc" } } },
  });
  return sendData(res, categories);
});

export default router;
