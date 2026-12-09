import { describe, expect, test } from "bun:test";
import { triggerScopeOptions } from "@/triggers/trigger-scope-options";

const organization = (admin: boolean, readOnly: boolean) =>
  triggerScopeOptions({ admin, readOnly }).find(
    ({ value }) => value === "team"
  );

describe("triggerScopeOptions", () => {
  test("offers Personal and Organization in that order", () => {
    expect(
      triggerScopeOptions({ admin: true, readOnly: false }).map(
        ({ label }) => label
      )
    ).toEqual(["Personal", "Organization"]);
  });

  test("lets admins pick Organization", () => {
    expect(organization(true, false)).toMatchObject({
      detail: undefined,
      disabled: false,
    });
  });

  test("locks Organization for members", () => {
    expect(organization(false, false)).toMatchObject({
      detail: "Admins only",
      disabled: true,
    });
  });

  test("shows a saved owner without the admin lock", () => {
    expect(organization(false, true)).toMatchObject({
      detail: undefined,
      disabled: false,
    });
  });
});
