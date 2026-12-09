import { Hinted } from "@avazal/ledger/api/budget";
import {
  Connecting,
  ConnectSource,
  CreateSource,
  DeliveriesQuery,
  DeliveryView,
  DisconnectSource,
  SetTargets,
  SourceCatalog,
  SourceList,
  SourceRef,
  SourcesQuery,
  SourceView,
  SourceWithSecret,
  TargetPage,
  TargetsQuery,
  UpdateSource,
} from "@avazal/ledger/api/sources/sources-schema";
import { EventQuery } from "@avazal/ledger/schema/events-get";
import { SearchQuery, SearchResult } from "@avazal/ledger/schema/events-search";
import { TailQuery, TailResult } from "@avazal/ledger/schema/events-tail";
import { WatchQuery, WatchResult } from "@avazal/ledger/schema/events-watch";
import { InboxDetail, InboxRef } from "@avazal/ledger/schema/inbox-get";
import {
  InboxCounts,
  InboxListed,
  InboxQuery,
} from "@avazal/ledger/schema/inbox-list";
import {
  InboxDone,
  InboxMarkInput,
  InboxSeen,
} from "@avazal/ledger/schema/inbox-mark";
import {
  InboxSettings,
  InboxSettingsInput,
} from "@avazal/ledger/schema/inbox-settings";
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
import { PeopleDirectory } from "@avazal/ledger/schema/people-directory";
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
import {
  LedgerTrigger,
  LedgerTriggerDraft,
  RecordedTriggerChannels,
  TriggerChannels,
  TriggerEvents,
  TriggerRef,
  Triggers,
  TriggerUpdate,
} from "@avazal/ledger/schema/trigger";
import {
  PastMatches,
  Run,
  RunRef,
  Runs,
  RunsQuery,
  TriggerPreviewInput,
} from "@avazal/ledger/schema/trigger-runs";
import { Usage } from "@avazal/ledger/schema/usage";
import { WorkQuery, WorkView } from "@avazal/ledger/schema/work-get";
import { WorkListQuery, WorkListResult } from "@avazal/ledger/schema/work-list";

export const serverSchemas = {
  "apps.list": [null, ConnectedApps],
  "deliveries.list": [DeliveriesQuery, Page(DeliveryView)],
  "events.get": [EventQuery, Hinted(LedgerEvent)],
  "events.search": [SearchQuery, Hinted(SearchResult)],
  "events.tail": [TailQuery, Hinted(TailResult)],
  "events.watch": [WatchQuery, WatchResult],
  "inbox.counts": [null, InboxCounts],
  "inbox.get": [InboxRef, Hinted(InboxDetail)],
  "inbox.list": [InboxQuery, Hinted(InboxListed)],
  "inbox.mark": [InboxMarkInput, InboxDone],
  "inbox.seen": [InboxSeen, InboxDone],
  "inbox.settings": [null, InboxSettings],
  "inbox.tune": [InboxSettingsInput, InboxSettings],
  "inbox.unmark": [InboxRef, InboxDone],
  "keys.create": [KeyCreate, CreatedKey],
  "keys.list": [null, Keys],
  "keys.revoke": [KeyRef, ApiKey],
  "links.decide": [LinkDecide, LinkDecided],
  "links.list": [LinksQuery, Hinted(EventLinks)],
  "members.list": [null, Members],
  "people.decide": [PeopleDecide, IdentityDecided],
  "people.directory": [null, PeopleDirectory],
  "people.find": [PeopleQuery, PeopleResult],
  "people.link": [PeopleLink, IdentityDecided],
  "people.list": [null, PeopleList],
  "people.merge": [PeopleMerge, PeopleMerged],
  "people.suggestions": [null, Suggestions],
  "people.unlink": [PeopleLink, IdentityDecided],
  "runs.list": [RunsQuery, Runs],
  "runs.retry": [RunRef, Run],
  "settings.get": [null, OrgSettings],
  "sources.catalog": [null, SourceCatalog],
  "sources.connect": [ConnectSource, Connecting],
  "sources.create": [CreateSource, SourceWithSecret],
  "sources.disconnect": [DisconnectSource, DisconnectSource],
  "sources.get": [SourceRef, SourceView],
  "sources.list": [SourcesQuery, SourceList],
  "sources.remove": [SourceRef, SourceRef],
  "sources.rotateSecret": [SourceRef, SourceWithSecret],
  "sources.update": [UpdateSource, SourceView],
  "targets.list": [TargetsQuery, TargetPage],
  "targets.set": [SetTargets, SetTargets],
  "timeline.get": [TimelineQuery, Hinted(TimelineResult)],
  "triggers.channels": [null, TriggerChannels],
  "triggers.recordedChannels": [null, RecordedTriggerChannels],
  "triggers.organizationChannels": [null, RecordedTriggerChannels],
  "triggers.create": [LedgerTriggerDraft, LedgerTrigger],
  "triggers.delete": [TriggerRef, TriggerRef],
  "triggers.events": [null, TriggerEvents],
  "triggers.get": [TriggerRef, LedgerTrigger],
  "triggers.list": [null, Triggers],
  "triggers.preview": [TriggerPreviewInput, PastMatches],
  "triggers.update": [TriggerUpdate, LedgerTrigger],
  "usage.get": [null, Usage],
  "work.get": [WorkQuery, Hinted(WorkView)],
  "work.list": [WorkListQuery, Hinted(WorkListResult)],
} as const;

export type ServerSchemas = typeof serverSchemas;
