import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { errorHandler } from "./errors.js";

describe("API error responses", () => {
  it("explains that a registration email is already in use", () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    errorHandler(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["email"] },
      }),
      {} as Request,
      response,
      vi.fn(),
    );

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "CONFLICT",
        message: "An account with this email already exists. Sign in with that email or use a different one.",
      },
    });
  });

  it("keeps the generic message for unrelated unique conflicts", () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    errorHandler(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["slug"] },
      }),
      {} as Request,
      response,
      vi.fn(),
    );

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      error: { code: "CONFLICT", message: "A record with those details already exists." },
    });
  });

  it("reports database connection failures as actionable service-unavailable errors", () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    errorHandler(
      new Prisma.PrismaClientInitializationError("Connection refused", "6.19.3"),
      {} as Request,
      response,
      vi.fn(),
    );

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "PostgreSQL is unavailable. Start the database and verify DATABASE_URL in server/.env.",
      },
    });
  });
});
