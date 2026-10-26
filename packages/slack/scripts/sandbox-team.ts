export const SANDBOX_TEAM = "T0CB9435L4X";

export const assertSandboxTeam = (teamId: string | undefined): void => {
  if (teamId !== SANDBOX_TEAM) {
    throw new Error(`refusing to run against team ${teamId ?? "unknown"}`);
  }
};
