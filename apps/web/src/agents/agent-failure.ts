import { Schema } from "effect";
import { apiErrorBody } from "@/lib/network/api";

const FALLBACK = "Try again in a moment.";

const messageBody = apiErrorBody(Schema.Struct({ message: Schema.String }));

export const failureMessage = (error: unknown) =>
  messageBody(error)?.message ?? FALLBACK;
