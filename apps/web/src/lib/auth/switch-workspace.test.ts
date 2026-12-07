import { afterAll, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";

const { restore, window } = installDom();
afterAll(restore);

const steps: string[] = [];
const setActive = mock(() => {
  steps.push("setActive");
  return Promise.resolve({ data: {}, error: null });
});
const wipeDeviceCache = mock(() => {
  steps.push("wipe");
  return Promise.resolve();
});

mock.module("@/lib/auth/auth-client", () => ({
  authClient: { organization: { setActive } },
  currentPath: () => "/",
}));
mock.module("@/data/device-cache/open-device-cache", () => ({
  wipeDeviceCache,
}));

const { switchWorkspace } = await import("@/lib/auth/auth-session-actions");

test("switching workspace wipes the device cache before the next org loads", async () => {
  Object.defineProperty(window, "location", {
    value: { assign: () => steps.push("assign") },
  });
  await switchWorkspace("org_b");
  expect(setActive).toHaveBeenCalledWith({ organizationId: "org_b" });
  expect(steps).toEqual(["setActive", "wipe", "assign"]);
});
