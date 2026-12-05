import type { Hinted } from "@avazal/ledger/api/budget";
import type {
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
import type { EventQuery } from "@avazal/ledger/schema/events-get";
import type {
  SearchQuery,
  SearchResult,
} from "@avazal/ledger/schema/events-search";
import type {
  ApiKey,
  CreatedKey,
  KeyCreate,
  KeyRef,
  Keys,
} from "@avazal/ledger/schema/keys";
import type { LedgerEvent } from "@avazal/ledger/schema/ledger-event";
import type {
  EventLinks,
  LinkDecide,
  LinkDecided,
  LinksQuery,
} from "@avazal/ledger/schema/links-list";
import type { Page } from "@avazal/ledger/schema/page";
import type {
  PeopleQuery,
  PeopleResult,
} from "@avazal/ledger/schema/people-find";
import type {
  IdentityDecided,
  PeopleDecide,
  PeopleLink,
  PeopleList,
  PeopleMerge,
  PeopleMerged,
  Suggestions,
} from "@avazal/ledger/schema/people-list";
import type {
  ConnectedApps,
  Members,
  OrgSettings,
} from "@avazal/ledger/schema/settings";
import type {
  TimelineQuery,
  TimelineResult,
} from "@avazal/ledger/schema/timeline-get";
import type { Usage } from "@avazal/ledger/schema/usage";
import type { WorkQuery, WorkView } from "@avazal/ledger/schema/work-get";
import type { Schema } from "effect";

type WithHint<S extends { readonly fields: Schema.Struct.Fields }> = ReturnType<
  typeof Hinted<S["fields"]>
>;

type Deliveries = ReturnType<
  typeof Page<
    Schema.Schema.Type<typeof DeliveryView>,
    Schema.Schema.Encoded<typeof DeliveryView>,
    never
  >
>;

export interface ServerSchemas {
  "apps.list": [null, typeof ConnectedApps];
  "deliveries.list": [typeof DeliveriesQuery, Deliveries];
  "events.get": [typeof EventQuery, WithHint<typeof LedgerEvent>];
  "events.search": [typeof SearchQuery, WithHint<typeof SearchResult>];
  "keys.create": [typeof KeyCreate, typeof CreatedKey];
  "keys.list": [null, typeof Keys];
  "keys.revoke": [typeof KeyRef, typeof ApiKey];
  "links.decide": [typeof LinkDecide, typeof LinkDecided];
  "links.list": [typeof LinksQuery, WithHint<typeof EventLinks>];
  "members.list": [null, typeof Members];
  "people.decide": [typeof PeopleDecide, typeof IdentityDecided];
  "people.find": [typeof PeopleQuery, typeof PeopleResult];
  "people.link": [typeof PeopleLink, typeof IdentityDecided];
  "people.list": [null, typeof PeopleList];
  "people.merge": [typeof PeopleMerge, typeof PeopleMerged];
  "people.suggestions": [null, typeof Suggestions];
  "people.unlink": [typeof PeopleLink, typeof IdentityDecided];
  "settings.get": [null, typeof OrgSettings];
  "sources.catalog": [null, typeof SourceCatalog];
  "sources.create": [typeof CreateSource, typeof SourceWithSecret];
  "sources.get": [typeof SourceRef, typeof SourceView];
  "sources.list": [null, typeof SourceList];
  "sources.rotateSecret": [typeof SourceRef, typeof SourceWithSecret];
  "sources.update": [typeof UpdateSource, typeof SourceView];
  "timeline.get": [typeof TimelineQuery, WithHint<typeof TimelineResult>];
  "usage.get": [null, typeof Usage];
  "work.get": [typeof WorkQuery, WithHint<typeof WorkView>];
}
