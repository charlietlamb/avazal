import { describe, expect, test } from "bun:test";
import { describeScopes } from "@/ledger/features/settings/api-keys/describe-scopes";

describe("describeScopes", () => {
  test("names what a key or app can do", () => {
    expect(describeScopes(["ledger:read"])).toBe("Read only");
    expect(describeScopes(["ledger:read", "offline_access"])).toBe("Read only");
    expect(describeScopes(["ledger:read", "links:decide"])).toBe(
      "Read and write"
    );
    expect(describeScopes(["ledger:write"])).toBe("Write only");
    expect(describeScopes(["offline_access"])).toBe("No access");
  });
});
