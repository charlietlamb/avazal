import { pgErrorCode } from "./pg-error";

const UNIQUE_VIOLATION = "23505";

export const isUniqueViolation = (error: unknown): boolean =>
  pgErrorCode(error) === UNIQUE_VIOLATION;
