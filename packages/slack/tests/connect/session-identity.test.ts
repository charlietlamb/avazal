import { expect, test } from "bun:test";
import { sameSlackAccount } from "../../src/auth/session-identity";

const expected = { teamId: "T1", memberId: "U1" };

test("matches the member on the same team", () => {
  expect(sameSlackAccount({ team_id: "T1", user_id: "U1" }, expected)).toBe(
    true
  );
});

test("matches a Grid workspace session by its enterprise id", () => {
  expect(
    sameSlackAccount(
      { team_id: "T9", user_id: "U1", enterprise_id: "T1" },
      expected
    )
  ).toBe(true);
});

test("rejects another member or another team", () => {
  expect(sameSlackAccount({ team_id: "T1", user_id: "U2" }, expected)).toBe(
    false
  );
  expect(
    sameSlackAccount(
      { team_id: "T2", user_id: "U1", enterprise_id: "E1" },
      expected
    )
  ).toBe(false);
});
