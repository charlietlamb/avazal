import { AuthRequestError } from "@/lib/auth/auth-result";

export interface InvitationProblem {
  readonly description: string;
  readonly switchAccount: boolean;
  readonly title: string;
}

const NEEDS_VERIFIED_EMAIL = new Set([
  "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION",
  "EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION",
]);

const UNAVAILABLE: InvitationProblem = {
  title: "Invitation unavailable",
  description:
    "It may have expired or been revoked. Ask whoever invited you for a new link.",
  switchAccount: false,
};

export const invitationProblem = (
  error: unknown,
  email: string | null
): InvitationProblem => {
  const code = error instanceof AuthRequestError ? error.code : null;
  const you = email ? `You're signed in as ${email}. ` : "";
  if (code === "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION") {
    return {
      title: "This invite is for a different email",
      description: `${you}Sign in with Google using the address the invite was sent to.`,
      switchAccount: true,
    };
  }
  if (code !== null && NEEDS_VERIFIED_EMAIL.has(code)) {
    return {
      title: "Confirm your email to join",
      description: `${you}Sign in with Google using that address to confirm it's yours.`,
      switchAccount: true,
    };
  }
  if (code === null && !(error instanceof AuthRequestError)) {
    return {
      title: "Couldn't load this invitation",
      description: "Check your connection and try again.",
      switchAccount: false,
    };
  }
  return UNAVAILABLE;
};
