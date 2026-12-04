import type { EventInput, LedgerEvent } from "../../src/event";
import type { LinkerInput } from "../linker/linker-contract";

const orgId = "org_identity_holdout";
const time = "2026-11-26T10:00:00Z";
const repo = "github:quartz-lab/orchard";
const slackActor = (id: string) => `slack:user:TIDENTITY:U${id}`;
const commitActor = "git:author:nk";

const member = (id: string, displayName: string, email?: string) => ({
  personId: `per_${id}`,
  displayName,
  actorKeys: [`github:user:${id}`],
  verifiedEmails: email ? [email] : [],
});

const members = [
  member("firth", "Iona Firth"),
  member("firth_other", "Iona Firth"),
  member("pike", "Leda Pike"),
  member("pike_other", "Leda Pike"),
  member("sun", "Niko Sun", "niko.sun@quartz.test"),
  member("wren", "Eleanor Wren"),
  ...[1, 2, 3, 4, 5].map((index) => member(`ash_${index}`, "Vera Ash")),
  member("yang", "Tara Yang"),
];

const slack = (
  actorId: string,
  displayName: string,
  pr?: string
): EventInput => ({
  actor: slackActor(actorId),
  subject: `slack:TIDENTITY/CIDENTITY/${actorId}${pr ? pr.slice(-2) : ""}`,
  title: "Orchard maintenance notes",
  type: "slack.message.posted",
  data: { displayName },
  ...(pr ? { refs: [{ to: pr, rel: "discusses" }] } : {}),
});

const sharedWork = (number: number): EventInput[] => {
  const pr = `${repo}/pull/${number}`;
  return [
    {
      actor: "github:user:firth",
      subject: pr,
      title: "Update the orchard maintenance schedule",
      type: "github.pull_request.opened",
    },
    slack("01", "Iona Firth", pr),
  ];
};

const drafts: EventInput[] = [
  ...sharedWork(31),
  ...sharedWork(32),
  slack("02", "Leda Pike"),
  {
    actor: commitActor,
    subject: `${repo}/commit/${"a".repeat(40)}`,
    title: "Prepare the orchard maintenance export",
    type: "github.commit.pushed",
    data: { authorEmail: "niko.sun@quartz.test" },
  },
  slack("04", "Nell"),
  slack("05", "Vera Ash"),
  slack("06", "Tara Yang"),
];

const context: LedgerEvent[] = drafts.map((draft, index) => ({
  ...draft,
  id: `evt_${String(index + 1).padStart(26, "0")}`,
  seq: index + 1,
  organizationId: orgId,
  sourceId: "src_identity_holdout",
  receivedAt: time,
  occurredAt: time,
  timeSource: "occurred",
  dedupeKey: `held-out-identity-${index + 1}`,
}));

export const identityInput: Omit<LinkerInput, "mode"> = {
  orgId,
  events: [],
  context,
  members,
};

export const identityTruth = [
  {
    actor: slackActor("01"),
    personId: "per_firth",
    case: "shared-work-namesakes",
  },
  {
    actor: slackActor("02"),
    personId: "per_pike",
    case: "name-only-namesakes",
  },
  { actor: commitActor, personId: "per_sun", case: "claimed-email-only" },
  { actor: slackActor("04"), personId: "per_wren", case: "unlinked-nickname" },
  { actor: slackActor("05"), personId: "per_ash_5", case: "crowded-shortlist" },
  {
    actor: slackActor("06"),
    personId: null,
    case: "namesake-not-in-directory",
  },
];
