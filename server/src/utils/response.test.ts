import type { Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { sendList } from "./response.js";

describe("list responses", () => {
  it("wraps list data and pagination metadata in the standard API envelope", () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    sendList(response, [{ id: "booking-1" }], 1, 8, 1);

    expect(response.json).toHaveBeenCalledWith({
      data: {
        data: [{ id: "booking-1" }],
        meta: { page: 1, pageSize: 8, total: 1, pageCount: 1 },
      },
    });
  });
});
