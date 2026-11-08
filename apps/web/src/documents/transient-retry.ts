import { ApiError } from "@/lib/network/api";

const RETRIES = 2;

const transient = (error: unknown) =>
  !(error instanceof ApiError && error.status < 500);

export const transientRetry = {
  retry: (attempt: number, error: unknown) =>
    attempt < RETRIES && transient(error),
  retryDelay: (attempt: number) => 1000 * 2 ** attempt,
};
