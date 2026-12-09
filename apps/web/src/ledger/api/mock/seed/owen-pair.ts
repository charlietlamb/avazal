import type { PersonRef } from "@/ledger/api/contract/person";
import { at } from "@/ledger/api/mock/clock";
import type { EventSpec } from "@/ledger/api/mock/seed/event-builder";
import type { SeedPerson } from "@/ledger/api/mock/seed/people";

const ogrant: PersonRef = { id: "per_ogrant", name: "ogrant" };
const owen: PersonRef = {
  id: "per_owen",
  name: "Owen Grant",
  image: "/demo/avatars/ben.svg",
};

export const seedOwenPair = (): SeedPerson[] => [
  {
    ...ogrant,
    team: true,
    member: false,
    lastSeenAt: at(2, "11:05"),
    accounts: [{ kind: "github", handle: "ogrant", key: "github:user:ogrant" }],
  },
  {
    ...owen,
    team: true,
    member: false,
    lastSeenAt: at(2, "09:30"),
    accounts: [
      { kind: "slack", handle: "Owen Grant", key: "slack:user:T03:U21" },
    ],
  },
];

export const owenPairEvents: EventSpec[] = [
  {
    id: "evt_04owen1105githubopened",
    at: at(2, "11:05"),
    sourceId: "src_github",
    type: "github.pull_request.opened",
    actor: "github:user:ogrant",
    person: ogrant,
    subject: "github:pr/avazal/avazal/1201",
    title: "Tidy webhook retries",
  },
  {
    id: "evt_04owen0930slackposted",
    at: at(2, "09:30"),
    sourceId: "src_slack",
    type: "slack.message.posted",
    actor: "slack:user:T03:U21",
    person: owen,
    subject: "slack:T03/C02ENG/1733100000",
    title: "Message in #eng",
    text: "retries are flaky again",
  },
];
