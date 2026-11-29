import { describe, expect, test } from "bun:test";
import { keyHint, viewOf } from "../src/repositories/connection-rows";

const row = {
  id: "acred_1",
  organizationId: "org_1",
  ownerUserId: "user_1",
  provider: "capy",
  accessKind: "key",
  label: "Capy",
  principal: "alice@example.com",
  hint: "••••1234",
  shared: false,
  status: "ok",
  targets: [],
  scopes: null,
  expiresAt: null,
  deviceId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe("connection view", () => {
  test("shows only the last four characters of a key", () => {
    expect(keyHint("capy_secret_value_1234")).toBe("••••1234");
  });

  test("treats any status other than ok as broken", () => {
    expect(viewOf(row, "user_1").status).toBe("ok");
    expect(viewOf({ ...row, status: "broken" }, "user_1").status).toBe(
      "broken"
    );
    expect(viewOf({ ...row, status: "unknown" }, "user_1").status).toBe(
      "broken"
    );
  });

  test("marks a key as mine only for its owner", () => {
    expect(viewOf(row, "user_1").mine).toBe(true);
    expect(viewOf(row, "user_2").mine).toBe(false);
  });
});
