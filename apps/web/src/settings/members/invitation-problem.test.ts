import { expect, test } from "bun:test";
import { AuthRequestError } from "@/lib/auth/auth-result";
import { invitationProblem } from "@/settings/members/invitation-problem";

const failed = (code: string | null, status = 403) =>
  new AuthRequestError("raw server message", status, code);

test("an unverified email gets a way forward instead of the raw message", () => {
  expect(
    invitationProblem(
      failed("EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION"),
      "pat@example.com"
    )
  ).toEqual({
    title: "Confirm your email to join",
    description:
      "You're signed in as pat@example.com. Sign in with Google using that address to confirm it's yours.",
    switchAccount: true,
  });
});

test("another account's invite asks to switch accounts", () => {
  expect(
    invitationProblem(
      failed("YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION"),
      null
    )
  ).toMatchObject({
    title: "This invite is for a different email",
    switchAccount: true,
  });
});

test("an expired or revoked invite says so without a dead end", () => {
  expect(invitationProblem(failed(null, 400), "pat@example.com")).toEqual({
    title: "Invitation unavailable",
    description:
      "It may have expired or been revoked. Ask whoever invited you for a new link.",
    switchAccount: false,
  });
});
