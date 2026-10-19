import { expect, test } from "bun:test";
import { MailRequestError } from "@/mail/mail-api";
import { toThreadState } from "@/mail/use-mail-data";

const THREAD = "mthr_1";
const serverError = new MailRequestError(`/v1/mail/threads/${THREAD}`, 500);

test("a thread still on its first attempt is loading", () => {
  expect(
    toThreadState(THREAD, { data: undefined, error: null, failureCount: 0 })
  ).toEqual({ status: "loading" });
});

test("a thread whose first attempt failed shows the error while it retries", () => {
  expect(
    toThreadState(THREAD, {
      data: undefined,
      error: null,
      failureCount: 1,
    })
  ).toEqual({ status: "error" });
});

test("a thread that exhausted its retries shows the error", () => {
  expect(
    toThreadState(THREAD, {
      data: undefined,
      error: serverError,
      failureCount: 4,
    })
  ).toEqual({ status: "error" });
});

test("a missing thread is reported as gone", () => {
  expect(
    toThreadState(THREAD, {
      data: undefined,
      error: new MailRequestError(`/v1/mail/threads/${THREAD}`, 404),
      failureCount: 1,
    })
  ).toEqual({ status: "missing" });
});
