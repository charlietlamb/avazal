export const apiError = (
  code: number,
  status: string,
  message: string,
  reason = status
) =>
  Response.json(
    {
      error: {
        code,
        message,
        status,
        errors: [{ message, domain: "global", reason }],
      },
    },
    { status: code }
  );

export const notFound = () =>
  apiError(404, "NOT_FOUND", "Requested entity was not found.");
