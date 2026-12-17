import { AccountStatus, UserRole } from "@prisma/client";
import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../db.js";
import { AppError } from "../utils/errors.js";

const COOKIE_NAME = "mrfixit_session";

export function issueSession(user: { id: string; role: UserRole }): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    subject: user.id,
    expiresIn: "12h",
  });
}

export function setSessionCookie(res: Parameters<RequestHandler>[1], token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 12 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Parameters<RequestHandler>[1]) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const cookie = req.cookies?.[COOKIE_NAME] as string | undefined;
  const authorization = req.header("authorization");
  const bearer = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : undefined;
  const token = cookie ?? bearer;

  if (!token) {
    return next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
  }

  let claims: string | jwt.JwtPayload;
  try {
    claims = jwt.verify(token, env.JWT_SECRET);
  } catch {
    return next(new AppError(401, "INVALID_SESSION", "Your session has expired. Sign in again."));
  }

  if (typeof claims === "string" || typeof claims.sub !== "string" || !claims.sub) {
    return next(new AppError(401, "INVALID_SESSION", "Your session has expired. Sign in again."));
  }

  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, role: true, accountStatus: true },
  });
  if (!user) {
    return next(new AppError(401, "INVALID_SESSION", "Your session has expired. Sign in again."));
  }
  if (user.accountStatus !== AccountStatus.ACTIVE) {
    return next(new AppError(403, "ACCOUNT_SUSPENDED", "This account is suspended. Contact an administrator."));
  }

  req.user = { id: user.id, role: user.role };
  return next();
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, "FORBIDDEN", "This account cannot perform that action."));
    }
    return next();
  };
}
