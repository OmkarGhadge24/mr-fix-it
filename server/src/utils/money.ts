import { AppError } from "./errors.js";

export function sumMoney(values: number[]): string {
  const cents = values.reduce((total, value) => {
    if (!Number.isFinite(value) || value < 0) {
      throw new AppError(400, "INVALID_AMOUNT", "Amounts must be non-negative.");
    }
    return total + Math.round(value * 100);
  }, 0);

  if (!Number.isSafeInteger(cents)) {
    throw new AppError(400, "INVALID_AMOUNT", "The total amount is too large.");
  }
  return (cents / 100).toFixed(2);
}
