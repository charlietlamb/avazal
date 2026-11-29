import { RunState } from "@avazal/schema/agents/runs/events";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { ResolvedRefs } from "@avazal/schema/refs/refs-api";
import { SharedCard, SharedObject } from "@avazal/schema/shared/api";
import {
  Task,
  TaskCreate,
  TaskSource,
  TaskValueUpdate,
} from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/network/api";

export const SharedViewer = Schema.Union(
  Schema.TaggedStruct("Member", {}),
  Schema.TaggedStruct("Guest", { teamName: Schema.String }),
  Schema.TaggedStruct("Link", {})
);
export type SharedViewer = typeof SharedViewer.Type;

const MEMBER = { _tag: "Member" } as const;

const SharedAccess = Schema.Struct({
  viewer: Schema.optionalWith(SharedViewer, { default: () => MEMBER }),
  partnerTeamName: Schema.optional(Schema.String),
  linkSharedBy: Schema.optional(Schema.String),
});

const [SharedList, SharedItem] = SharedObject.members;

const SharedPlace = SharedList.omit("_tag", "fileId", "title");

const DocBlock = Schema.Union(
  Schema.TaggedStruct("Paragraph", { text: Schema.String }),
  Schema.TaggedStruct("Heading", { text: Schema.String }),
  Schema.TaggedStruct("Check", { text: Schema.String, checked: Schema.Boolean })
);
export type DocBlock = typeof DocBlock.Type;

const SharedDoc = Schema.TaggedStruct("Doc", {
  ...SharedPlace.fields,
  title: Schema.String,
  authorName: Schema.String,
  editedAt: Schema.DateFromString,
  blocks: Schema.Array(DocBlock),
});

const RunStep = Schema.Struct({
  label: Schema.String,
  detail: Schema.optional(Schema.String),
});

const SharedRun = Schema.TaggedStruct("Run", {
  ...SharedPlace.fields,
  title: Schema.String,
  agentName: Schema.String,
  runBy: Schema.String,
  state: RunState,
  startedAt: Schema.DateFromString,
  endedAt: Schema.NullOr(Schema.DateFromString),
  prompt: Schema.String,
  steps: Schema.Array(RunStep),
  answer: Schema.Array(Schema.String),
});

const AccessibleObject = Schema.Union(
  Schema.extend(SharedList, SharedAccess),
  Schema.extend(SharedItem, SharedAccess),
  Schema.extend(SharedDoc, SharedAccess),
  Schema.extend(SharedRun, SharedAccess)
);
export type AccessibleObject = typeof AccessibleObject.Type;
export type ListObject = Extract<AccessibleObject, { _tag: "List" | "Item" }>;
export type ReadObject = Extract<AccessibleObject, { _tag: "Doc" | "Run" }>;
export type SharedDocObject = Extract<ReadObject, { _tag: "Doc" }>;
export type SharedRunObject = Extract<ReadObject, { _tag: "Run" }>;

export const isReadObject = (object: AccessibleObject): object is ReadObject =>
  object._tag === "Doc" || object._tag === "Run";

const SharedResolution = Schema.Union(AccessibleObject, SharedCard);
export type SharedResolution = typeof SharedResolution.Type;

export const isSharedCard = Schema.is(SharedCard);

export const PresenceViewer = Schema.Struct({
  name: Schema.String,
  image: Schema.NullOr(Schema.String),
});
export type PresenceViewer = typeof PresenceViewer.Type;

const PresenceEvent = Schema.parseJson(
  Schema.Struct({ viewers: Schema.Array(PresenceViewer) })
);

export type SharedStreamEvent =
  | { readonly _tag: "Changed" }
  | { readonly _tag: "Presence"; readonly viewers: readonly PresenceViewer[] };

export const parseStreamEvent = (
  type: string,
  data: string
): SharedStreamEvent | null => {
  if (type === "file.changed") {
    return { _tag: "Changed" };
  }
  if (type !== "presence") {
    return null;
  }
  const presence = Schema.decodeUnknownOption(PresenceEvent)(data);
  return presence._tag === "Some"
    ? { _tag: "Presence", viewers: presence.value.viewers }
    : null;
};

const STREAM_EVENTS = ["file.changed", "presence"] as const;

export const openSharedStream = (
  id: string,
  handlers: {
    readonly onClosed: () => void;
    readonly onEvent: (event: SharedStreamEvent) => void;
  }
) => {
  const source = new EventSource(
    `/v1/shared/${encodeURIComponent(id)}/events`,
    { withCredentials: true }
  );
  for (const type of STREAM_EVENTS) {
    source.addEventListener(type, (message) => {
      const event = parseStreamEvent(type, String(message.data));
      if (event !== null) {
        handlers.onEvent(event);
      }
    });
  }
  source.addEventListener("error", () => {
    if (source.readyState === EventSource.CLOSED) {
      handlers.onClosed();
    }
  });
  return () => source.close();
};

const encodeCreate = Schema.encodeSync(TaskCreate);
const encodeUpdate = Schema.encodeSync(TaskValueUpdate);

const listPath = (fileId: ExternalId) =>
  `/v1/shared/lists/${encodeURIComponent(fileId)}`;

export const fetchShared = (id: string, signal?: AbortSignal) =>
  requestJson(SharedResolution, `/v1/shared/${encodeURIComponent(id)}`, {
    signal,
  });

export const fetchSharedTasks = (fileId: ExternalId, signal?: AbortSignal) =>
  requestJson(TaskSource, `${listPath(fileId)}/tasks`, { signal });

export const createSharedTask = (fileId: ExternalId, create: TaskCreate) =>
  requestJson(
    Task,
    `${listPath(fileId)}/items`,
    jsonBody("POST", encodeCreate(create))
  );

export const updateSharedTask = (
  fileId: ExternalId,
  itemId: ExternalId,
  update: TaskValueUpdate
) =>
  requestJson(
    Task,
    `${listPath(fileId)}/items/${encodeURIComponent(itemId)}`,
    jsonBody("PATCH", encodeUpdate(update))
  );

export const issueUrl = async (url: string) => {
  const resolved = await requestJson(
    ResolvedRefs,
    "/v1/refs/resolve",
    jsonBody("POST", { urls: [url] })
  );
  return Object.values(resolved)[0]?.url ?? null;
};
