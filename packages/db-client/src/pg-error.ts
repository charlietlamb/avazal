export const pgErrorCode = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null) {
    return;
  }
  const inner = "cause" in error ? pgErrorCode(error.cause) : undefined;
  if (inner !== undefined) {
    return inner;
  }
  return "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;
};
