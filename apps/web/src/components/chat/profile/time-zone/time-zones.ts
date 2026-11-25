import { tzOffset } from "@date-fns/tz";
import { zoneCity } from "@/components/chat/status/status-time";

type NameStyle = "long" | "shortOffset";

export interface ZoneOption {
  readonly city: string;
  readonly id: string;
  readonly offset: string;
  readonly search: string;
}

const SPACES = /\s+/;

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterOf = (timeZone: string, style: NameStyle) => {
  const key = `${timeZone} ${style}`;
  const known = formatters.get(key);
  if (known !== undefined) {
    return known;
  }
  const made = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: style,
  });
  formatters.set(key, made);
  return made;
};

export const zoneName = (timeZone: string, at: Date, style: NameStyle) =>
  formatterOf(timeZone, style)
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value ?? timeZone;

export const zoneOptions = (at: Date, current: string): readonly ZoneOption[] =>
  [...new Set([current, ...Intl.supportedValuesOf("timeZone")])]
    .map((id) => ({ id, minutes: tzOffset(id, at) }))
    .sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id))
    .map(({ id }) => {
      const offset = zoneName(id, at, "shortOffset");
      return {
        id,
        city: zoneCity(id),
        offset,
        search: [id, zoneName(id, at, "long"), offset]
          .join(" ")
          .replaceAll("_", " ")
          .toLowerCase(),
      };
    });

export const matchingZones = (
  options: readonly ZoneOption[],
  query: string
) => {
  const words = query.trim().toLowerCase().split(SPACES).filter(Boolean);
  return options.filter((option) =>
    words.every((word) => option.search.includes(word))
  );
};
