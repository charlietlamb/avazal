import { Schema } from "effect";
import { Text } from "./text";

const WEB_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:"]);

export const WebUrl = Text(2048).pipe(
  Schema.filter(
    (value) =>
      (URL.canParse(value) && WEB_PROTOCOLS.has(new URL(value).protocol)) ||
      "Use an absolute http or https URL"
  )
);
