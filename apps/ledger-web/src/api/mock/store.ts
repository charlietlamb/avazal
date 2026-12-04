import type { EventView } from "@/api/contract/event";
import type { Identities } from "@/api/contract/person";
import { readFixture } from "@/api/mock/fixture";
import {
  seedAuthUser,
  seedInvitations,
  seedJoinable,
  seedPasskeys,
  seedSessions,
} from "@/api/mock/seed/auth";
import { seedBulkEvents } from "@/api/mock/seed/bulk-events";
import { seedChains } from "@/api/mock/seed/chains";
import { buildEvent } from "@/api/mock/seed/event-builder";
import { seedEventSpecs } from "@/api/mock/seed/events";
import { seedPeople } from "@/api/mock/seed/people";
import { SOURCE_CATALOG, seedSources } from "@/api/mock/seed/sources";
import {
  seedRuns,
  seedTriggers,
  TRIGGER_EVENTS,
} from "@/api/mock/seed/triggers";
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
} from "@/api/mock/seed/workspace";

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
    .map((spec, index) => buildEvent(spec, index + 1))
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

export const createStore = () => ({
  events: seedEvents(),
  people: seedPeople(),
  sources: seedSources(),
  catalog: SOURCE_CATALOG,
  chains: seedChains(),
  triggers: seedTriggers(),
  triggerEvents: TRIGGER_EVENTS,
  runs: seedRuns(),
  keys: seedKeys(),
  apps: seedApps(),
  members: seedMembers(),
  viewer: seedViewer(),
  invites: seedInvites(),
  workspace: seedWorkspace(),
  identities: seedIdentities(),
  usage: seedUsage(),
  auth: {
    user: seedAuthUser(),
    sessions: seedSessions(),
    passkeys: seedPasskeys(),
    joinable: seedJoinable(),
    invitations: seedInvitations(),
  },
});

export type MockStore = ReturnType<typeof createStore>;
