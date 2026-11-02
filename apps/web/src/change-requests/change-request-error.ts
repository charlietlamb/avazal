import { toAppError } from "@/errors/app-error";

const SECONDS_PER_MINUTE = 60;

export const changeRequestErrorText = (error: unknown) => {
  const appError = toAppError(error);
  if (appError._tag !== "RateLimited") {
    return "Couldn't start your request. Try again in a moment.";
  }
  const minutes = Math.max(
    1,
    Math.ceil(
      (appError.retryAfterSeconds ?? SECONDS_PER_MINUTE) / SECONDS_PER_MINUTE
    )
  );
  return `Too many requests right now. Try again in ${minutes} min.`;
};
