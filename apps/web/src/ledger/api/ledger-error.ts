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

export const isUnavailable = (error: unknown) =>
  error instanceof LedgerError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 429;
