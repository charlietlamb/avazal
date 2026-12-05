export class LedgerError extends Error {
  readonly hint?: string;
  readonly operation: string;

  constructor(operation: string, message: string, hint?: string) {
    super(message);
    this.name = "LedgerError";
    this.operation = operation;
    this.hint = hint;
  }
}
