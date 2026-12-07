import type { AppError, AppErrorTag } from "@/errors/app-error";

export interface ErrorMeta extends Record<string, unknown> {
  readonly inlineErrors?: true | readonly AppErrorTag[];
  readonly persistPages?: number;
}

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ErrorMeta;
    queryMeta: ErrorMeta;
  }
}

export const INLINE_ERRORS = {
  inlineErrors: true,
} as const satisfies ErrorMeta;

export const MISSING_INLINE = {
  inlineErrors: ["NotFound"],
} as const satisfies ErrorMeta;

export const handledInline = (meta: ErrorMeta | undefined, error: AppError) => {
  const inline = meta?.inlineErrors;
  return inline === true || (inline?.includes(error._tag) ?? false);
};

const RETRYABLE: ReadonlySet<AppErrorTag> = new Set([
  "Network",
  "ServerUnreachable",
  "ServerError",
  "Unknown",
]);

const UNREACHABLE: ReadonlySet<AppErrorTag> = new Set([
  "Network",
  "ServerUnreachable",
]);

const MAX_QUERY_RETRIES = 3;

export const isUnreachable = (error: AppError) => UNREACHABLE.has(error._tag);

export const isTimedOut = (error: unknown) =>
  error instanceof DOMException && error.name === "TimeoutError";

export const isAborted = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

export const shouldRetryQuery = (failures: number, error: AppError) =>
  failures < MAX_QUERY_RETRIES && RETRYABLE.has(error._tag);

export const makeQueryToastLedger = () => {
  const toasted = new Map<string, AppErrorTag>();
  return {
    failed: (queryHash: string, error: AppError) => {
      const repeat = toasted.get(queryHash) === error._tag;
      toasted.set(queryHash, error._tag);
      return !repeat;
    },
    succeeded: (queryHash: string) => {
      toasted.delete(queryHash);
    },
  };
};

export const entersReauth = (previous: boolean, next: boolean) =>
  next && !previous;
