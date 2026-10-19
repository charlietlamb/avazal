import { describe, expect, test } from "bun:test";
import { composeProblem } from "@/mail/compose-api";
import { MailRequestError } from "@/mail/mail-api";

const failed = (status: number, body: unknown) =>
  new MailRequestError("/v1/mail/compose/mcmp_1/send", status, body);

describe("composeProblem", () => {
  test("explains each compose error the API can return", () => {
    expect([
      composeProblem(failed(409, { _tag: "NoMailbox" })),
      composeProblem(
        failed(400, { _tag: "InvalidRecipients", invalid: ["bad@", "x"] })
      ),
      composeProblem(failed(400, { _tag: "InvalidRecipients", invalid: [] })),
      composeProblem(
        failed(422, { _tag: "InvalidSender", email: "pending@acme.test" })
      ),
      composeProblem(failed(422, { _tag: "InvalidSendTime", reason: "past" })),
      composeProblem(
        failed(422, { _tag: "InvalidSendTime", reason: "tooFar" })
      ),
      composeProblem(failed(404, null)),
      composeProblem(failed(500, null)),
    ]).toEqual([
      "Connect Gmail to write and send mail.",
      "Gmail can't send to bad@, x.",
      "Add a recipient.",
      "Gmail won't send from pending@acme.test. Pick another From address.",
      "That time has passed. Pick a later one.",
      "Pick a time in the next year.",
      "This draft is gone.",
      null,
    ]);
  });
});
