import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  desktopGlyph,
  phoneGlyph,
} from "@/ledger/components/icon/glyphs/auth-glyphs";

const BROWSERS = [
  ["Edg/", "Edge"],
  ["Firefox/", "Firefox"],
  ["Chrome/", "Chrome"],
  ["Safari/", "Safari"],
] as const;

const SYSTEMS = [
  ["iPhone", "iOS"],
  ["iPad", "iPadOS"],
  ["Android", "Android"],
  ["Mac OS X", "macOS"],
  ["Windows", "Windows"],
  ["Linux", "Linux"],
] as const;

const MOBILE = /iPhone|iPad|Android/;

const pick = (
  userAgent: string,
  table: readonly (readonly [string, string])[]
) => table.find(([token]) => userAgent.includes(token))?.[1];

export const describeSession = (
  userAgent: string
): { readonly glyph: Glyph; readonly label: string } => {
  const glyph = MOBILE.test(userAgent) ? phoneGlyph : desktopGlyph;
  const system = pick(userAgent, SYSTEMS) ?? "Unknown device";
  if (userAgent.includes("Avazal/")) {
    return {
      glyph,
      label: `Avazal for ${system === "macOS" ? "Mac" : system}`,
    };
  }
  const browser = pick(userAgent, BROWSERS) ?? "Browser";
  return { glyph, label: `${browser} on ${system}` };
};
