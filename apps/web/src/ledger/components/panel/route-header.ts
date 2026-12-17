import type { LinkProps } from "@tanstack/react-router";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { logGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import {
  ACCOUNT_SETTINGS,
  BOARDS,
  LOG_PATH,
  SETTINGS_PAGE,
  STAFF_PAGES,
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
const PAGES = [...BOARDS, ...Object.values(STAFF_PAGES)];
const LOG = BOARDS.find(({ to }) => to === LOG_PATH);

const parentOf = (pathname: string) =>
  pathname.startsWith("/events/")
    ? LOG
    : PAGES.filter(
        ({ to }) => to !== "/" && pathname.startsWith(`${to}/`)
      ).sort((a, b) => b.to.length - a.to.length)[0];

export const routeHeader = (pathname: string): RouteHeader => {
  const setting = SETTINGS.find(({ to }) => to === pathname);
  if (setting) {
    return {
      glyph: SETTINGS_PAGE.glyph,
      parent: SETTINGS_PAGE,
      title: setting.label,
    };
  }
  const page = PAGES.find(({ to }) => to === pathname);
  if (page) {
    return { glyph: page.glyph, title: page.label };
  }
  const parent = parentOf(pathname);
  return parent ? { glyph: parent.glyph, parent } : { glyph: logGlyph };
};
