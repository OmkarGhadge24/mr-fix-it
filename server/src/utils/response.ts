import type { Response } from "express";

export function sendData<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ data });
}

export function sendList<T>(
  res: Response,
  data: T[],
  page: number,
  pageSize: number,
  total: number,
) {
  return sendData(res, {
    data,
    meta: {
      page,
      pageSize,
      total,
      pageCount: Math.ceil(total / pageSize),
    },
  });
}
