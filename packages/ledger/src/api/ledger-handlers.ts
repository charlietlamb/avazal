import { Layer } from "effect";
import { EntitiesLive } from "./handlers/entities-handlers";
import { EventsLive, TimelineLive } from "./handlers/events-handlers";
import { InboxLive } from "./handlers/inbox-handlers";
import { LinksLive } from "./handlers/links-handlers";
import { OrganizationLive } from "./handlers/organization-handlers";
import { PeopleLive } from "./handlers/people-handlers";
import { RunsLive, TriggersLive } from "./handlers/triggers-handlers";
import { WorkLive } from "./handlers/work-handlers";
import { DeliveriesLive } from "./sources/deliveries-handlers";
import { SourcesLive } from "./sources/sources-handlers";
import { TargetsLive } from "./sources/targets-handlers";

export const LedgerHandlersLive = Layer.mergeAll(
  EventsLive,
  EntitiesLive,
  TimelineLive,
  WorkLive,
  InboxLive,
  TriggersLive,
  RunsLive,
  LinksLive,
  PeopleLive,
  OrganizationLive,
  SourcesLive,
  TargetsLive,
  DeliveriesLive
);
