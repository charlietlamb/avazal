import { Console } from "effect";
import { RequestFailed } from "./cli-client";

export const print = (value: unknown) =>
  Console.log(
    typeof value === "string" ? value : JSON.stringify(value, null, 2)
  );

const messageOf = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  "message" in body &&
  typeof body.message === "string"
    ? body.message
    : JSON.stringify(body, null, 2);

export const failureText = (error: unknown) => {
  if (error instanceof RequestFailed) {
    return `HTTP ${error.status}: ${messageOf(error.body)}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};
