import { Context, type Effect, Option } from "effect";
import type {
  ProviderNotConfigured,
  ProviderUnreachable,
  SourceNotFound,
} from "../../intake/intake-errors";
import type { PersonRequired } from "../../schema/api-errors";
import type { StoreUnavailable } from "../../schema/errors";
import type { GithubScope } from "../../schema/github-scope";
import type {
  ChooseForbidden,
  NotChoosable,
} from "../../sources/slack/targets/choice";
import type { CallerShape } from "../caller";
import type {
  ConnectableKind,
  GithubDetail,
  GmailDetail,
  LinearDetail,
  SlackDetail,
  TargetPage,
} from "./sources-schema";
import type { SourceStatus } from "./wire-kinds";

type ListFailure = SourceNotFound | ProviderUnreachable | StoreUnavailable;

type SetFailure = ListFailure | ChooseForbidden | NotChoosable;

export type Viewer = Pick<CallerShape, "orgId" | "person">;

export interface ConnectedDetail<D> {
  readonly detail: D;
  readonly status?: SourceStatus;
}

export interface SourceConnector<D> {
  readonly available: boolean;
  readonly connect: (
    caller: CallerShape,
    sourceId: string | undefined,
    organization: boolean
  ) => Effect.Effect<
    string,
    SourceNotFound | ProviderNotConfigured | PersonRequired | StoreUnavailable
  >;
  readonly details: (
    viewer: Viewer
  ) => Effect.Effect<ReadonlyMap<string, ConnectedDetail<D>>, StoreUnavailable>;
  readonly disconnect?: (
    caller: CallerShape,
    sourceId: string,
    organization: boolean
  ) => Effect.Effect<boolean, StoreUnavailable>;
  readonly personal?: boolean;
  readonly targets: {
    readonly adminOnly: boolean;
    readonly list: (
      caller: CallerShape,
      sourceId: string,
      cursor: string | undefined,
      organization: boolean
    ) => Effect.Effect<TargetPage, ListFailure>;
    readonly set: (
      caller: CallerShape,
      sourceId: string,
      ids: readonly string[],
      organization: boolean
    ) => Effect.Effect<void, SetFailure>;
  };
}

export interface SourceConnectorsShape {
  readonly github: SourceConnector<typeof GithubDetail.Type> & {
    readonly setScope: (
      orgId: string,
      sourceId: string,
      scope: GithubScope
    ) => Effect.Effect<boolean, StoreUnavailable>;
  };
  readonly gmail: SourceConnector<typeof GmailDetail.Type>;
  readonly linear: SourceConnector<typeof LinearDetail.Type>;
  readonly slack: SourceConnector<typeof SlackDetail.Type>;
}

export class SourceConnectors extends Context.Tag(
  "@avazal/ledger/SourceConnectors"
)<SourceConnectors, SourceConnectorsShape>() {}

const CONNECTED_KINDS: Readonly<Record<string, ConnectableKind>> = {
  slack: "slack",
  github_app: "github",
  linear_app: "linear",
  gmail: "gmail",
};

export const connectedKind = (stored: string) =>
  Option.fromNullable(CONNECTED_KINDS[stored]);
