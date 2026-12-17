import { AccountStatus, UserRole } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/mr_fix_it_test";
  process.env.JWT_SECRET = "test-secret-with-more-than-thirty-two-characters";
  process.env.POSTGIS_ENABLED = "false";
  return { findUnique: vi.fn() };
});

vi.mock("../db.js", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));

import { env } from "../config/env.js";
import { issueSession, requireAuth, requireRole } from "./auth.js";

function requestWithSession(token: string): Request {
  return {
    cookies: { mrfixit_session: token },
    header: () => undefined,
  } as unknown as Request;
}

describe("session and role authorization", () => {
  beforeEach(() => {
    mocks.findUnique.mockReset();
  });

  it("signs a session with the account subject", () => {
    const token = issueSession({ id: "account-1", role: UserRole.CUSTOMER });
    expect(jwt.verify(token, env.JWT_SECRET)).toMatchObject({
      sub: "account-1",
      role: UserRole.CUSTOMER,
    });
  });

  it("blocks requests when the account is suspended", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "account-1",
      role: UserRole.CUSTOMER,
      accountStatus: AccountStatus.SUSPENDED,
    });
    const request = requestWithSession(issueSession({ id: "account-1", role: UserRole.CUSTOMER }));
    const next = vi.fn<NextFunction>();

    await requireAuth(request, {} as Response, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      status: 403,
      code: "ACCOUNT_SUSPENDED",
    }));
  });

  it("uses the current database role instead of a stale token role", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "account-1",
      role: UserRole.TECHNICIAN,
      accountStatus: AccountStatus.ACTIVE,
    });
    const request = requestWithSession(issueSession({ id: "account-1", role: UserRole.CUSTOMER }));
    const next = vi.fn<NextFunction>();

    await requireAuth(request, {} as Response, next);

    expect(request.user).toEqual({ id: "account-1", role: UserRole.TECHNICIAN });
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects a request whose authenticated role is not permitted", () => {
    const request = {
      user: { id: "account-1", role: UserRole.CUSTOMER },
    } as Request;
    const next = vi.fn<NextFunction>();

    requireRole(UserRole.ADMIN)(request, {} as Response, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      status: 403,
      code: "FORBIDDEN",
    }));
  });
});
