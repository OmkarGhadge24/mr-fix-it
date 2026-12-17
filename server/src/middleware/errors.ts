import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/errors.js";

export const notFoundRoute: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: "The requested API route was not found." },
  });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Check the highlighted fields and try again.",
        details: error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
  }

  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message },
    });
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    console.error("Database connection failed", error.message);
    return res.status(503).json({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "PostgreSQL is unavailable. Start the database and verify DATABASE_URL in server/.env.",
      },
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = error.meta?.target;
      const isEmailConflict = Array.isArray(target)
        ? target.some((field) => typeof field === "string" && /email/i.test(field))
        : typeof target === "string" && /email/i.test(target);
      return res.status(409).json({
        error: {
          code: "CONFLICT",
          message: isEmailConflict
            ? "An account with this email already exists. Sign in with that email or use a different one."
            : "A record with those details already exists.",
        },
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: "The requested resource was not found." },
      });
    }
  }

  console.error("Unhandled API error", error);
  return res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "The request could not be completed." },
  });
};
