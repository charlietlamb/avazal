export class LedgerError extends Error {
  readonly body: unknown;
  readonly operation: string;
  readonly status: number;
  readonly traceId: string | null;

  constructor(
    operation: string,
    status: number,
    body: unknown = null,
    traceId: string | null = null
  ) {
    super(`${operation} ${status}`);
    this.name = "LedgerError";
    this.body = body;
    this.operation = operation;
    this.status = status;
    this.traceId = traceId;
  }
}

const UNAVAILABLE: ReadonlySet<number> = new Set([400, 403, 404]);

export const isUnavailable = (error: unknown) =>
  error instanceof LedgerError && UNAVAILABLE.has(error.status);

const TRANSIENT: ReadonlySet<number> = new Set([408, 429]);

export const isPermanent = (error: unknown) =>
  error instanceof LedgerError &&
  (error.status === 501 ||
    (error.status >= 400 &&
      error.status < 500 &&
      !TRANSIENT.has(error.status)));

export const UNAVAILABLE_INLINE = {
  inlineErrors: ["BadRequest", "Forbidden", "NotFound"],
} as const;
