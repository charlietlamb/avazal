import { expect, test } from "bun:test";
import { installerUrl } from "@/lib/desktop/desktop-download";

test("installer urls point at the mac feed", () => {
  expect(installerUrl("arm64")).toBe(
    "https://downloads.avazal.com/mac/Avazal-arm64.dmg"
  );
  expect(installerUrl("x64")).toBe(
    "https://downloads.avazal.com/mac/Avazal-x64.dmg"
  );
});
