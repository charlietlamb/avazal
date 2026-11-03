import {
  DESKTOP_SCHEME,
  DEV_DESKTOP_SCHEME,
} from "@avazal/schema/desktop-bridge";

export const desktopScheme = import.meta.env.DEV
  ? DEV_DESKTOP_SCHEME
  : DESKTOP_SCHEME;
