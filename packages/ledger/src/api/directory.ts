import { Context, type DateTime, type Effect, type Option } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { OrganizationId } from "../schema/ids";
import type {
  ConnectedApps,
  Members,
  OrgSettings,
  Role,
} from "../schema/settings";

export class Directory extends Context.Tag("@avazal/ledger/Directory")<
  Directory,
  {
    readonly role: (
      orgId: string,
      userId: string,
      memberSince?: DateTime.Utc
    ) => Effect.Effect<Option.Option<Role>, StoreUnavailable>;
    readonly members: (
      orgId: OrganizationId
    ) => Effect.Effect<Members, StoreUnavailable>;
    readonly settings: (
      orgId: OrganizationId,
      userId: string
    ) => Effect.Effect<OrgSettings, StoreUnavailable>;
    readonly apps: (
      orgId: OrganizationId,
      userId: string
    ) => Effect.Effect<ConnectedApps, StoreUnavailable>;
  }
>() {}
