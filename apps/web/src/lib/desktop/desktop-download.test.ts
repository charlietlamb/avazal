import { afterEach, expect, test } from "bun:test";
import { detectMacArch, installerUrl } from "@/lib/desktop/desktop-download";

const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");

const withUserAgentData = (userAgentData: unknown) =>
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { userAgentData },
  });

const reportingArchitecture = (architecture: string) => ({
  getHighEntropyValues: () => Promise.resolve({ architecture }),
});

afterEach(() => {
  if (original) {
    Object.defineProperty(globalThis, "navigator", original);
  }
});

test("installer urls point at the mac feed", () => {
  expect(installerUrl("arm64")).toBe(
    "https://downloads.avazal.com/mac/Avazal-arm64.dmg"
  );
  expect(installerUrl("x64")).toBe(
    "https://downloads.avazal.com/mac/Avazal-x64.dmg"
  );
});

test("x86 hint picks the intel build", async () => {
  withUserAgentData(reportingArchitecture("x86"));
  expect(await detectMacArch()).toBe("x64");
});

test("arm hint picks apple silicon", async () => {
  withUserAgentData(reportingArchitecture("arm"));
  expect(await detectMacArch()).toBe("arm64");
});

test("missing or failing hints default to apple silicon", async () => {
  withUserAgentData(undefined);
  expect(await detectMacArch()).toBe("arm64");
  withUserAgentData({
    getHighEntropyValues: () => Promise.reject(new Error("denied")),
  });
  expect(await detectMacArch()).toBe("arm64");
});
