import { type FakeUserInput, userJson } from "../messages/render";
import type {
  FakeConversationKind,
  FakeTab,
  SlackUserJson,
  WorkspaceState,
} from "./workspace-state";

export interface FakeConversationInput {
  readonly archived?: boolean;
  readonly creator?: string;
  readonly externalHost?: string;
  readonly id: string;
  readonly isGeneral?: boolean;
  readonly kind: FakeConversationKind;
  readonly members: readonly string[];
  readonly name?: string;
  readonly purpose?: string;
  readonly tabs?: readonly FakeTab[];
  readonly topic?: string;
}

export const addUser = (
  workspace: WorkspaceState,
  input: FakeUserInput
): SlackUserJson => {
  const user = userJson(workspace.team, input);
  workspace.users.set(user.id, user);
  return user;
};

export const addConversation = (
  workspace: WorkspaceState,
  now: number,
  input: FakeConversationInput
) => {
  workspace.conversations.set(input.id, {
    archived: input.archived ?? false,
    created: Math.floor(now / 1000),
    creator: input.creator ?? input.members[0] ?? "",
    externalHost: input.externalHost ?? null,
    id: input.id,
    isGeneral: input.isGeneral ?? false,
    kind: input.kind,
    lastRead: new Map(),
    members: new Set(input.members),
    messages: [],
    name: input.name,
    purpose: input.purpose ?? "",
    replies: new Map(),
    tabs: [...(input.tabs ?? [])],
    topic: input.topic ?? "",
  });
  return input.id;
};
