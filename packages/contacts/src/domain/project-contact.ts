import type { Interaction, Strength } from "@avazal/schema/contacts";
import { domainOf, isFreeMail } from "./eligibility";
import { typicalReplyHours } from "./reply-speed";
import { strength } from "./strength";

export interface ContactFacts {
  readonly firstSeenAt: Date | null;
  readonly lastEmailedAt: Date | null;
  readonly lastMetAt: Date | null;
  readonly nextMeetingAt: Date | null;
  readonly strength: Strength;
  readonly threadCount: number;
  readonly typicalReplyHours: number | null;
}

const WORD_BREAK = /[-_]/;
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov"]);

const latest = (dates: readonly Date[]) =>
  dates.reduce<Date | null>(
    (best, at) => (best && best >= at ? best : at),
    null
  );
const earliest = (dates: readonly Date[]) =>
  dates.reduce<Date | null>(
    (best, at) => (best && best <= at ? best : at),
    null
  );

const titleCase = (label: string) =>
  label
    .split(WORD_BREAK)
    .filter((word) => word !== "")
    .map((word) => `${word[0]?.toUpperCase()}${word.slice(1)}`)
    .join(" ");

export const companyFromDomain = (address: string) => {
  const domain = domainOf(address);
  if (domain === "" || isFreeMail(domain)) {
    return null;
  }
  const labels = domain.split(".");
  const tail =
    labels.length > 2 && SECOND_LEVEL.has(labels.at(-2) ?? "") ? 3 : 2;
  const name = labels.at(-tail);
  return name ? titleCase(name) : null;
};

export const projectContact = (
  interactions: readonly Interaction[],
  now: Date
): ContactFacts => {
  const sorted = interactions.toSorted(
    (a, b) => a.at.getTime() - b.at.getTime()
  );
  const past = sorted.filter((interaction) => interaction.at <= now);
  const of = <Tag extends Interaction["_tag"]>(tag: Tag) =>
    past.filter(
      (i): i is Extract<Interaction, { _tag: Tag }> => i._tag === tag
    );
  const emails = past.flatMap((i) => (i._tag === "Met" ? [] : [i]));
  const met = of("Met");
  return {
    firstSeenAt: earliest(sorted.map((i) => i.at)),
    lastEmailedAt: latest(emails.map((i) => i.at)),
    lastMetAt: latest(met.map((i) => i.at)),
    nextMeetingAt: earliest(
      sorted.filter((i) => i._tag === "Met" && i.at > now).map((i) => i.at)
    ),
    threadCount: new Set(emails.map((i) => i.threadId)).size,
    typicalReplyHours: typicalReplyHours(
      of("Replied").map((i) => i.latencyMinutes)
    ),
    strength: strength(
      {
        sent: of("EmailSent").length,
        received: of("EmailReceived").length,
        met: met.length,
        lastAt: latest(past.map((i) => i.at)),
      },
      now
    ),
  };
};
