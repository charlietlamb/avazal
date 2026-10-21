import { expect, test } from "bun:test";
import { MailRequestError } from "@/mail/mail-api";
import { toThreadState } from "@/mail/use-mail-data";

const THREAD = "mthr_1";
const serverError = new MailRequestError(`/v1/mail/threads/${THREAD}`, 500);

test("a thread still on its first attempt is loading", () => {
  expect(
    toThreadState(
      THREAD,
      {
        data: undefined,
        error: null,
        failureReason: null,
      },
      null
    )
  ).toEqual({ status: "loading", row: null });
});

test("a thread whose first attempt failed shows the error while it retries", () => {
  expect(
    toThreadState(
      THREAD,
      {
        data: undefined,
        error: null,
        failureReason: serverError,
      },
      null
    )
  ).toEqual({ status: "error", error: serverError, row: null });
});

test("a thread that exhausted its retries shows the error", () => {
  expect(
    toThreadState(
      THREAD,
      {
        data: undefined,
        error: serverError,
        failureReason: serverError,
      },
      null
    )
  ).toEqual({ status: "error", error: serverError, row: null });
});

test("a missing thread is reported as gone", () => {
  expect(
    toThreadState(
      THREAD,
      {
        data: undefined,
        error: new MailRequestError(`/v1/mail/threads/${THREAD}`, 404),
        failureReason: null,
      },
      null
    )
  ).toEqual({ status: "missing" });
});
