import { expect, test } from "bun:test";
import { workspaceSlug } from "../src/workspace-slug";

const RANDOM_ACME = /^acme-[0-9a-f]{6}$/;

test("slugs are lowercase, dash-separated, and suffixed", () => {
  expect(workspaceSlug("Ana's workspace", "x7k2")).toBe("ana-s-workspace-x7k2");
  expect(workspaceSlug("!!!", "x7k2")).toBe("x7k2");
});

test("slugs get a fresh random suffix by default", () => {
  expect(workspaceSlug("Acme")).toMatch(RANDOM_ACME);
  expect(workspaceSlug("Acme")).not.toBe(workspaceSlug("Acme"));
});
