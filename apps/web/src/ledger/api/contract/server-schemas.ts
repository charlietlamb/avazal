import { Hinted } from "@avazal/ledger/api/budget";
import {
  CreateSource,
  DeliveriesQuery,
  DeliveryView,
  SourceCatalog,
  SourceList,
  SourceRef,
  SourceView,
  SourceWithSecret,
  UpdateSource,
} from "@avazal/ledger/api/sources/sources-schema";
import { EventQuery } from "@avazal/ledger/schema/events-get";
import { SearchQuery, SearchResult } from "@avazal/ledger/schema/events-search";
import { TailQuery, TailResult } from "@avazal/ledger/schema/events-tail";
import { InboxDetail, InboxRef } from "@avazal/ledger/schema/inbox-get";
import {
  InboxCounts,
  InboxPage,
  InboxQuery,
} from "@avazal/ledger/schema/inbox-list";
import { InboxSeen } from "@avazal/ledger/schema/inbox-mark";
import {
  ApiKey,
  CreatedKey,
  KeyCreate,
  KeyRef,
  Keys,
} from "@avazal/ledger/schema/keys";
import { LedgerEvent } from "@avazal/ledger/schema/ledger-event";
import {
  EventLinks,
  LinkDecide,
  LinkDecided,
  LinksQuery,
} from "@avazal/ledger/schema/links-list";
import { Page } from "@avazal/ledger/schema/page";
import { PeopleQuery, PeopleResult } from "@avazal/ledger/schema/people-find";
import {
  IdentityDecided,
  PeopleDecide,
  PeopleLink,
  PeopleList,
  PeopleMerge,
  PeopleMerged,
  Suggestions,
} from "@avazal/ledger/schema/people-list";
import {
  ConnectedApps,
  Members,
  OrgSettings,
} from "@avazal/ledger/schema/settings";
import {
  TimelineQuery,
  TimelineResult,
} from "@avazal/ledger/schema/timeline-get";
import { Usage } from "@avazal/ledger/schema/usage";
import { WorkQuery, WorkView } from "@avazal/ledger/schema/work-get";
import { WorkListQuery, WorkListResult } from "@avazal/ledger/schema/work-list";
import { Schema } from "effect";

export const serverSchemas = {
  "apps.list": [null, ConnectedApps],
  "deliveries.list": [DeliveriesQuery, Page(DeliveryView)],
  "events.get": [EventQuery, Hinted(LedgerEvent)],
  "events.search": [SearchQuery, Hinted(SearchResult)],
  "events.tail": [TailQuery, Hinted(TailResult)],
  "keys.create": [KeyCreate, CreatedKey],
  "keys.list": [null, Keys],
  "keys.revoke": [KeyRef, ApiKey],
  "links.decide": [LinkDecide, LinkDecided],
  "links.list": [LinksQuery, Hinted(EventLinks)],
  "members.list": [null, Members],
  "people.decide": [PeopleDecide, IdentityDecided],
  "people.find": [PeopleQuery, PeopleResult],
  "people.link": [PeopleLink, IdentityDecided],
  "people.list": [null, PeopleList],
  "people.merge": [PeopleMerge, PeopleMerged],
  "people.suggestions": [null, Suggestions],
  "people.unlink": [PeopleLink, IdentityDecided],
  "settings.get": [null, OrgSettings],
  "sources.catalog": [null, SourceCatalog],
  "sources.create": [CreateSource, SourceWithSecret],
  "sources.get": [SourceRef, SourceView],
  "sources.list": [null, SourceList],
  "sources.remove": [SourceRef, SourceRef],
  "sources.rotateSecret": [SourceRef, SourceWithSecret],
  "sources.update": [UpdateSource, SourceView],
  "timeline.get": [TimelineQuery, Hinted(TimelineResult)],
  "usage.get": [null, Usage],
  "work.get": [WorkQuery, Hinted(WorkView)],
  "work.list": [WorkListQuery, Hinted(WorkListResult)],
} as const;

export type ServerSchemas = typeof serverSchemas;

export const pendingInboxSchemas = {
  "inbox.counts": [null, InboxCounts],
  "inbox.get": [InboxRef, InboxDetail],
  "inbox.list": [InboxQuery, InboxPage],
  "inbox.seen": [InboxSeen, Schema.Struct({})],
  "inbox.unmark": [InboxRef, Schema.Struct({})],
} as const;
