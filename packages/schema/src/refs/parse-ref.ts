import type { ObjectRef } from "./object-ref";
import { parseAvazal } from "./parsers/avazal";
import { parseGmail } from "./parsers/gmail";
import { parseGoogleCalendar } from "./parsers/google-calendar";
import { parseGoogleDrive } from "./parsers/google-drive";
import { parseSlack } from "./parsers/slack";

const PROVIDER_PARSERS = [
  parseGmail,
  parseGoogleCalendar,
  parseSlack,
  parseGoogleDrive,
];

export const parseRef = (
  raw: string,
  ownHost: string | null = null
): ObjectRef | null => {
  for (const parse of PROVIDER_PARSERS) {
    const ref = parse(raw);
    if (ref !== null) {
      return ref;
    }
  }
  return parseAvazal(raw, ownHost);
};
