import { BUTTON_VARIANTS } from "@avazal/ui/lib/styles/buttons/button-variants";

const ICON_SM = "size-7 [&_svg:not([class*='size-'])]:size-3.5";
const ICON_XS = "size-6 [&_svg:not([class*='size-'])]:size-3.5";
const MAIL_ICON =
  "size-7 rounded-sm text-icon hover:bg-selected hover:text-ink-secondary [&_svg:not([class*='size-'])]:size-3.75";
const HEADER =
  "size-7 rounded-control text-icon hover:text-ink-secondary aria-expanded:bg-alpha-4 aria-expanded:text-ink [&_svg]:size-3.75";
const ROW = "size-5 rounded-xs text-ink-subtle";

export const ICON_BUTTON_LOOKS = {
  bare: `${BUTTON_VARIANTS.bare} ${ICON_SM}`,
  "bare-xs": `${BUTTON_VARIANTS.bare} ${ICON_XS}`,
  ghost: `${BUTTON_VARIANTS.ghost} ${ICON_SM}`,
  header: `${BUTTON_VARIANTS.bare} ${ICON_SM} ${HEADER}`,
  mail: `${BUTTON_VARIANTS.ghost} ${MAIL_ICON}`,
  "mail-quiet": `${BUTTON_VARIANTS.quiet} ${MAIL_ICON}`,
  row: `${BUTTON_VARIANTS.ghost} ${MAIL_ICON} ${ROW}`,
  titlebar: `${BUTTON_VARIANTS.titlebar} ${ICON_SM}`,
} as const;

export type IconButtonLook = keyof typeof ICON_BUTTON_LOOKS;
