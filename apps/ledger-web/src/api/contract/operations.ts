import type {
  ApiKey,
  ConnectedApp,
  CreatedKey,
  CreateKeyInput,
} from "@/api/contract/access";
import type {
  AuthSession,
  AuthStatus,
  CreateOrganizationInput,
  CurrentSession,
  Invitation,
  Organization,
  Passkey,
  SocialSignIn,
} from "@/api/contract/auth";
import type { Chain, ChainState, ChainSummary } from "@/api/contract/chain";
import type { EventView } from "@/api/contract/event";
import type { Identities, Person } from "@/api/contract/person";
import type {
  Delivery,
  Source,
  SourceKind,
  SourceSummary,
  SourceWithSecret,
} from "@/api/contract/source";
import type {
  Trigger,
  TriggerInput,
  TriggerRun,
  TriggerWhen,
} from "@/api/contract/trigger";
import type {
  Invite,
  Member,
  Role,
  Session,
  Usage,
  Workspace,
} from "@/api/contract/workspace";

export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

interface Items<T> {
  readonly items: readonly T[];
}

export type TimeRange = "today" | "week" | "month";

export interface EventsSearchInput {
  readonly cursor?: string;
  readonly limit?: number;
  readonly people?: readonly string[];
  readonly q?: string;
  readonly range?: TimeRange;
  readonly sources?: readonly SourceKind[];
}

interface Op<Input, Output> {
  readonly input: Input;
  readonly output: Output;
}

interface ById {
  readonly id: string;
}
type None = Record<string, never>;

interface Operations {
  "apps.list": Op<None, Items<ConnectedApp>>;
  "auth.getSession": Op<None, CurrentSession>;
  "auth.listSessions": Op<None, readonly AuthSession[]>;
  "auth.organization.acceptInvitation": Op<
    { readonly invitationId: string },
    { readonly invitation: Invitation }
  >;
  "auth.organization.create": Op<CreateOrganizationInput, Organization>;
  "auth.organization.getInvitation": Op<ById, Invitation>;
  "auth.organization.listUserInvitations": Op<None, readonly Invitation[]>;
  "auth.passkey.addPasskey": Op<{ readonly name?: string }, Passkey>;
  "auth.passkey.deletePasskey": Op<ById, AuthStatus>;
  "auth.passkey.listUserPasskeys": Op<None, readonly Passkey[]>;
  "auth.revokeOtherSessions": Op<None, AuthStatus>;
  "auth.revokeSession": Op<{ readonly token: string }, AuthStatus>;
  "auth.signIn.magicLink": Op<
    { readonly callbackURL: string; readonly email: string },
    AuthStatus
  >;
  "auth.signIn.social": Op<
    { readonly callbackURL: string; readonly provider: "google" },
    SocialSignIn
  >;
  "auth.signOut": Op<None, { readonly success: boolean }>;
  "auth.updateUser": Op<{ readonly name: string }, AuthStatus>;
  "chains.get": Op<ById, Chain>;
  "chains.list": Op<
    { readonly q?: string; readonly state?: ChainState },
    Items<ChainSummary>
  >;
  "deliveries.list": Op<{ readonly sourceId: string }, Items<Delivery>>;
  "events.get": Op<ById, EventView>;
  "events.search": Op<EventsSearchInput, Page<EventView>>;
  "identities.dismiss": Op<ById, Identities>;
  "identities.list": Op<None, Identities>;
  "invites.list": Op<None, Items<Invite>>;
  "keys.create": Op<CreateKeyInput, CreatedKey>;
  "keys.list": Op<None, Items<ApiKey>>;
  "keys.revoke": Op<ById, ApiKey>;
  "members.invite": Op<{ readonly email: string; readonly role: Role }, Invite>;
  "members.list": Op<None, Items<Member>>;
  "members.update": Op<{ readonly id: string; readonly role: Role }, Member>;
  "people.get": Op<ById, Person>;
  "people.link": Op<
    { readonly accountKey: string; readonly personId: string },
    Identities
  >;
  "people.list": Op<{ readonly q?: string }, Items<Person>>;
  "runs.list": Op<{ readonly triggerId?: string }, Items<TriggerRun>>;
  "runs.retry": Op<ById, TriggerRun>;
  "session.get": Op<None, Session>;
  "sources.catalog": Op<None, Items<SourceSummary>>;
  "sources.create": Op<
    { readonly kind: SourceKind; readonly name: string },
    SourceWithSecret
  >;
  "sources.get": Op<ById, Source>;
  "sources.list": Op<None, Items<Source>>;
  "sources.rotateSecret": Op<ById, SourceWithSecret>;
  "triggers.create": Op<TriggerInput, Trigger>;
  "triggers.events": Op<None, Items<TriggerWhen>>;
  "triggers.get": Op<ById, Trigger>;
  "triggers.list": Op<None, Items<Trigger>>;
  "triggers.run": Op<ById, TriggerRun>;
  "triggers.update": Op<
    ById & Partial<TriggerInput> & { readonly enabled?: boolean },
    Trigger
  >;
  "usage.get": Op<None, Usage>;
  "workspace.get": Op<None, Workspace>;
  "workspace.update": Op<Partial<Omit<Workspace, "id">>, Workspace>;
  "workspaces.join": Op<ById, Organization>;
  "workspaces.joinable": Op<None, Items<Organization>>;
}

export type OperationName = keyof Operations;
export type InputOf<Name extends OperationName> = Operations[Name]["input"];
export type OutputOf<Name extends OperationName> = Operations[Name]["output"];

export type Transport = <Name extends OperationName>(
  name: Name,
  input: InputOf<Name>
) => Promise<OutputOf<Name>>;
