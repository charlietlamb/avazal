import type { EventView } from "@/ledger/api/contract/event";
import type { Identities } from "@/ledger/api/contract/person";
import type {
  ServerInput,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import type { Delivery } from "@/ledger/api/contract/source";
import { readFixture } from "@/ledger/api/mock/fixture";
import { seedAsks } from "@/ledger/api/mock/seed/asks";
import {
  seedAuthUser,
  seedPasskeys,
  seedSessions,
} from "@/ledger/api/mock/seed/auth";
import { seedBulkEvents } from "@/ledger/api/mock/seed/bulk-events";
import { seedChainWaiting } from "@/ledger/api/mock/seed/chain-waiting";
import { seedChains } from "@/ledger/api/mock/seed/chains";
import { buildEvent } from "@/ledger/api/mock/seed/event-builder";
import { seedEventSpecs } from "@/ledger/api/mock/seed/events";
import { withExtreme } from "@/ledger/api/mock/seed/extreme";
import { seedPeople } from "@/ledger/api/mock/seed/people";
import { SOURCE_CATALOG, seedSources } from "@/ledger/api/mock/seed/sources";
import { seedTargets } from "@/ledger/api/mock/seed/targets";
import { seedRuns, seedTriggers } from "@/ledger/api/mock/seed/triggers";
import {
  seedApps,
  seedInvites,
  seedKeys,
  seedLinked,
  seedMembers,
  seedSuggestions,
  seedUnlinked,
  seedUsage,
  seedViewer,
  seedWorkspace,
} from "@/ledger/api/mock/seed/workspace";

const newestFirst = (a: EventView, b: EventView) =>
  b.occurredAt.localeCompare(a.occurredAt);

const seedEvents = (): EventView[] => {
  const fixture = readFixture();
  const designed = seedEventSpecs().filter(
    (spec) => fixture.events === undefined || fixture.events.includes(spec.id)
  );
  const bulk = fixture.bulk === false ? [] : seedBulkEvents();
  const specs = [...designed, ...bulk].toSorted((a, b) =>
    a.at.localeCompare(b.at)
  );
  return specs
    .map((spec, index) => {
      const text = fixture.eventText?.[spec.id] ?? spec.text;
      return buildEvent({ ...spec, text }, index + 1);
    })
    .sort(newestFirst);
};

const seedIdentities = (): Identities => {
  const { suggestions } = readFixture();
  return {
    suggestions: seedSuggestions().filter(
      (suggestion) =>
        suggestions === undefined || suggestions.includes(suggestion.id)
    ),
    linked: seedLinked(),
    unlinked: seedUnlinked(),
  };
};

const seedStore = () => ({
  events: seedEvents(),
  people: seedPeople(),
  sources: seedSources(),
  targets: seedTargets(),
  deliveries: [] as Delivery[],
  catalog: SOURCE_CATALOG,
  chains: seedChains(),
  waiting: seedChainWaiting(),
  asks: seedAsks(readFixture().inboxItems),
  marks: new Map<string, ServerInput<"inbox.mark">>(),
  inboxSettings: <ServerOutput<"inbox.settings">>{
    sensitivity: "quiet",
    note: "",
    picks: {},
    slackDms: true,
    slackConnected: readFixture().slackConnected ?? true,
  },
  keys: seedKeys(),
  apps: seedApps(),
  members: seedMembers(),
  viewer: seedViewer(),
  invites: seedInvites(),
  workspace: seedWorkspace(),
  identities: seedIdentities(),
  usage: seedUsage(),
  triggers: seedTriggers(),
  runs: seedRuns(),
  auth: {
    user: seedAuthUser(),
    sessions: seedSessions(),
    passkeys: seedPasskeys(),
  },
});

export type MockStore = ReturnType<typeof seedStore>;

export const createStore = (): MockStore =>
  readFixture().extreme ? withExtreme(seedStore()) : seedStore();
