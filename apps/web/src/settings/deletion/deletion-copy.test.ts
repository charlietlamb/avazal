import { expect, test } from "bun:test";
import { ApiError } from "@/lib/network/api";
import {
  canDeleteWorkspace,
  deletionProblem,
  emailMatches,
  scheduledDeletionNotice,
  workspaceMatches,
} from "./deletion-copy";

test("account confirmation ignores case, but not whitespace or an empty identity", () => {
  expect(emailMatches("Pat@Example.com", "PAT@example.COM")).toBe(true);
  expect(emailMatches("pat@example.com", "pat@example.com ")).toBe(false);
  expect(emailMatches("", "")).toBe(false);
});
test("workspace confirmation requires the exact name and only owners get the control", () => {
  expect(workspaceMatches("Avazal", "Avazal")).toBe(true);
  expect(workspaceMatches("Avazal", "avazal")).toBe(false);
  expect(workspaceMatches("Avazal", " Avazal")).toBe(false);
  expect(workspaceMatches("", "")).toBe(false);
  expect(canDeleteWorkspace("owner")).toBe(true);
  for (const role of ["admin", "member", undefined]) {
    expect(canDeleteWorkspace(role)).toBe(false);
  }
});
test("a scheduled deletion exposes the date and an unscheduled account explains its grace period", () => {
  expect(scheduledDeletionNotice(null)).toContain("7-day grace period");
  expect(scheduledDeletionNotice("2026-01-08T12:00:00Z")).toContain(
    "Your account will be deleted on"
  );
  expect(scheduledDeletionNotice("2026-01-08T12:00:00Z")).toContain("2026");
});
test("ownership and stale-session errors have actionable copy", () => {
  const error = (status: number, tag: string) =>
    new ApiError("/v1/account/deletion", status, { _tag: tag });
  expect(deletionProblem(error(409, "OwnershipTransferRequired"))).toContain(
    "Transfer ownership or delete the workspace first"
  );
  expect(deletionProblem(error(403, "ReauthenticationRequired"))).toContain(
    "sign out and sign in again"
  );
  expect(
    deletionProblem(error(400, "OrganizationConfirmationMismatch"))
  ).toContain("match exactly");
  expect(deletionProblem(error(400, "AccountConfirmationMismatch"))).toContain(
    "account email"
  );
  expect(deletionProblem(new Error("private provider detail"))).not.toContain(
    "private provider detail"
  );
});
