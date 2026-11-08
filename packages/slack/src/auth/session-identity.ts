import type { AuthTest } from "../schemas/auth-test";

export interface ExpectedSlackAccount {
  readonly memberId: string;
  readonly teamId: string;
}

export const sameSlackAccount = (
  auth: Pick<AuthTest, "team_id" | "user_id" | "enterprise_id">,
  expected: ExpectedSlackAccount
): boolean =>
  auth.user_id === expected.memberId &&
  (auth.team_id === expected.teamId || auth.enterprise_id === expected.teamId);
