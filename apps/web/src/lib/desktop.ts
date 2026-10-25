import {
  DESKTOP_BRIDGE,
  type DesktopBridge,
} from "@avazal/schema/desktop-bridge";

const bridgeOf = (scope: object): DesktopBridge | null =>
  (scope as Record<string, DesktopBridge | undefined>)[DESKTOP_BRIDGE] ?? null;

export const desktop: DesktopBridge | null =
  typeof window === "undefined" ? null : bridgeOf(window);
