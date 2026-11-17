import { fullDate } from "@avazal/ui/lib/time/time-label";
import { apiErrorTag, hasStatus } from "@/lib/network/api";

export const emailMatches = (expected: string, entered: string) =>
  expected.length > 0 && entered.toLowerCase() === expected.toLowerCase();
export const workspaceMatches = (expected: string, entered: string) =>
  expected.length > 0 && entered === expected;
export const canDeleteWorkspace = (role: string | undefined) =>
  role === "owner";
export const scheduledDeletionNotice = (scheduledAt: string | null) =>
  scheduledAt === null
    ? "Permanently delete your account and personal data after a 7-day grace period. You can cancel before then."
    : `Your account will be deleted on ${fullDate(new Date(scheduledAt))}.`;

export const deletionProblem = (error: unknown): string => {
  if (
    apiErrorTag(error) === "OwnershipTransferRequired" ||
    hasStatus(error, 409)
  ) {
    return "You're the only owner of a workspace with other members. Transfer ownership or delete the workspace first.";
  }
  if (
    apiErrorTag(error) === "ReauthenticationRequired" ||
    hasStatus(error, 401)
  ) {
    return "For your security, sign out and sign in again before deleting.";
  }
  if (apiErrorTag(error) === "OrganizationConfirmationMismatch") {
    return "The workspace name must match exactly.";
  }
  if (apiErrorTag(error) === "AccountConfirmationMismatch") {
    return "Enter your account email to confirm.";
  }
  return "Couldn't complete the deletion request. Please try again.";
};
