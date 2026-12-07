import type { LinkProps } from "@tanstack/react-router";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  logGlyph,
  settingsGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import {
  ACCOUNT_SETTINGS,
  BOARDS,
  WORKSPACE_SETTINGS,
} from "@/ledger/components/shell/dashboard-pages";

interface Crumb {
  readonly label: string;
  readonly to: LinkProps["to"];
}

interface RouteHeader {
  readonly glyph: Glyph;
  readonly parent?: Crumb;
  readonly title?: string;
}

const SETTINGS = [...ACCOUNT_SETTINGS, ...WORKSPACE_SETTINGS];
const SETTINGS_CRUMB: Crumb = { label: "Settings", to: "/settings" };
const LOG = BOARDS.find(({ to }) => to === "/");

const parentOf = (pathname: string) =>
  pathname.startsWith("/events/")
    ? LOG
    : BOARDS.find(({ to }) => to !== "/" && pathname.startsWith(`${to}/`));

export const routeHeader = (pathname: string): RouteHeader => {
  const setting = SETTINGS.find(({ to }) => to === pathname);
  if (setting) {
    return {
      glyph: settingsGlyph,
      parent: SETTINGS_CRUMB,
      title: setting.label,
    };
  }
  const board = BOARDS.find(({ to }) => to === pathname);
  if (board) {
    return { glyph: board.glyph, title: board.label };
  }
  const parent = parentOf(pathname);
  return parent ? { glyph: parent.glyph, parent } : { glyph: logGlyph };
};
