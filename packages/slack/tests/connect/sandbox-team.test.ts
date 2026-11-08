import { expect, test } from "bun:test";
import { assertSandboxTeam, SANDBOX_TEAM } from "../../scripts/sandbox-team";

test("sandbox scripts run only against the sandbox team", () => {
  expect(() => assertSandboxTeam(SANDBOX_TEAM)).not.toThrow();
  expect(() => assertSandboxTeam("T0REALWORK")).toThrow(
    "refusing to run against team T0REALWORK"
  );
  expect(() => assertSandboxTeam(undefined)).toThrow(
    "refusing to run against team unknown"
  );
});
