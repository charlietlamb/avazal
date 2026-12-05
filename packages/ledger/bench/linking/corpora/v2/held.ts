import { existsSync } from "node:fs";
import { requireConfirmOptIn } from "../../confirm/opt-in";
import type { V2Split } from "./spec";

export const heldDir = (split: Exclude<V2Split, "dev">) =>
  new URL(`held/${split}/`, import.meta.url);

export const requireOpen = (split: V2Split) => {
  if (split === "dev") {
    return;
  }
  if (!existsSync(heldDir(split))) {
    throw new Error(
      `v2 ${split} is held by the benchmark thread; only dev is open`
    );
  }
  if (split === "confirm") {
    requireConfirmOptIn("v2 confirm");
  }
};
