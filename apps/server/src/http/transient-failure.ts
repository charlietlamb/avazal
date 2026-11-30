import { Cause } from "effect";

const NETWORK_CODES: ReadonlySet<string> = new Set([
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
]);
const UNAVAILABLE_SQLSTATES = /^(?:08|53|57P0[1-3]$|57014$)/;
const DROPPED_CONNECTION =
  /Connection terminated|timeout exceeded when trying to connect/i;
const MAX_DEPTH = 5;

const codeOf = (error: object) =>
  "code" in error && typeof error.code === "string" ? error.code : undefined;

const isTransientError = (error: unknown, depth = 0): boolean => {
  if (typeof error !== "object" || error === null || depth > MAX_DEPTH) {
    return false;
  }
  const code = codeOf(error);
  if (
    code !== undefined &&
    (NETWORK_CODES.has(code) || UNAVAILABLE_SQLSTATES.test(code))
  ) {
    return true;
  }
  if (error instanceof Error && DROPPED_CONNECTION.test(error.message)) {
    return true;
  }
  return [
    "cause" in error ? error.cause : undefined,
    "error" in error ? error.error : undefined,
  ].some((inner) => inner !== error && isTransientError(inner, depth + 1));
};

export const isTransientFailure = (cause: Cause.Cause<unknown>) =>
  [...Cause.defects(cause), ...Cause.failures(cause)].some((error) =>
    isTransientError(error)
  );
