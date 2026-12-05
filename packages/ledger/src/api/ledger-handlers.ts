import { Layer } from "effect";
import { EventsLive, TimelineLive } from "./handlers/events-handlers";
import { LinksLive } from "./handlers/links-handlers";
import { OrganizationLive } from "./handlers/organization-handlers";
import { PeopleLive } from "./handlers/people-handlers";
import { WorkLive } from "./handlers/work-handlers";

export const LedgerHandlersLive = Layer.mergeAll(
  EventsLive,
  TimelineLive,
  WorkLive,
  LinksLive,
  PeopleLive,
  OrganizationLive
);
