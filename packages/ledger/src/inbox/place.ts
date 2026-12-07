import type { Place } from "../schema/inbox";
import type { SourceKind } from "../sources/source-kind";

const MAX_NAME = 300;
const REPOSITORY = /^github:([^/]+\/[^/]+)\//;

const channelOf = (data: unknown) => {
  const name = (data as { channelName?: unknown } | undefined)?.channelName;
  return typeof name === "string" && name !== "" ? `#${name}` : undefined;
};

const NAMES: Record<
  SourceKind,
  (subject: string, data: unknown) => string | undefined
> = {
  slack: (_, data) => channelOf(data),
  github: (subject) => REPOSITORY.exec(subject)?.[1],
  gmail: () => "Email",
  generic: () => undefined,
};

export const placeOf = (
  source: SourceKind,
  subject: string,
  data: unknown
): Place => ({
  source,
  name: (NAMES[source](subject, data) ?? subject).slice(0, MAX_NAME),
});
