import type { AppError } from "@/errors/app-error";

export interface Received {
  readonly message: string | null;
  readonly traceId: string | null;
}

type StatusTag =
  | "BadRequest"
  | "Unauthorized"
  | "Forbidden"
  | "NotFound"
  | "Conflict"
  | "ServerUnreachable"
  | "ServerError";

const BY_STATUS: Readonly<Record<number, StatusTag>> = {
  400: "BadRequest",
  401: "Unauthorized",
  403: "Forbidden",
  404: "NotFound",
  409: "Conflict",
  502: "ServerUnreachable",
  503: "ServerUnreachable",
  504: "ServerUnreachable",
};

export const fromStatus = (status: number, received: Received): AppError => {
  if (status === 429) {
    return { _tag: "RateLimited", ...received, retryAfterSeconds: null };
  }
  const tag: StatusTag | null =
    BY_STATUS[status] ?? (status >= 500 ? "ServerError" : null);
  return tag === null
    ? { _tag: "Unknown", ...received, serverTag: null }
    : { _tag: tag, ...received };
};
