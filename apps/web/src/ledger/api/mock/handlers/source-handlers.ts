import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { Source } from "@/ledger/api/contract/source";
import { found, type HandlersOf, nextId } from "@/ledger/api/mock/handler";
import { charlie } from "@/ledger/api/mock/seed/people";
import type { MockStore } from "@/ledger/api/mock/store";

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const SECRET_HINT_LENGTH = 4;

const signingSecret = () => `whsec_${crypto.randomUUID().replaceAll("-", "")}`;

const secretHint = (secret: string) => secret.slice(-SECRET_HINT_LENGTH);

const withHint = (source: Source, hint: string): Source => {
  if (source.kind === "webhook") {
    return { ...source, webhook: { ...source.webhook, secretHint: hint } };
  }
  return source.kind === "github" && source.github.via === "webhook"
    ? { ...source, github: { ...source.github, secretHint: hint } }
    : source;
};

export const findSource = (
  operation: keyof DashboardOperations,
  store: MockStore,
  id: string
) =>
  found(
    operation,
    store.sources.find((source) => source.id === id),
    id
  );

export const replaceSource = (store: MockStore, next: Source) => {
  store.sources = store.sources.map((source) =>
    source.id === next.id ? next : source
  );
  return next;
};

export const sourceHandlers = {
  "sources.list": (store, { kind, status }) => ({
    items: store.sources.filter(
      (source) =>
        (kind === undefined || source.kind === kind) &&
        (status === undefined || source.status === status)
    ),
  }),
  "sources.catalog": (store) => ({ items: store.catalog }),
  "sources.get": (store, { id }) => findSource("sources.get", store, id),
  "sources.create": (store, { kind, name }) => {
    const secret = signingSecret();
    const endpoint = {
      url: `https://in.avazal.com/w/autumn/${slug(name)}`,
      secretHint: secretHint(secret),
    };
    const common = {
      id: nextId("src"),
      name,
      status: "waiting" as const,
      enabled: true,
      owner: charlie,
      visibility: "workspace" as const,
      createdAt: new Date().toISOString(),
    };
    const source: Source =
      kind === "github"
        ? { ...common, kind, github: { via: "webhook", ...endpoint } }
        : { ...common, kind, webhook: { ...endpoint, fields: [] } };
    store.sources = [...store.sources, source];
    return { ...source, secret };
  },
  "sources.rotateSecret": (store, { id }) => {
    const secret = signingSecret();
    const rotated = replaceSource(
      store,
      withHint(
        findSource("sources.rotateSecret", store, id),
        secretHint(secret)
      )
    );
    return { ...rotated, secret };
  },
  "sources.update": (store, { id, enabled, name, scope }) => {
    const source = findSource("sources.update", store, id);
    const isEnabled = enabled ?? source.enabled;
    const received = source.lastEvent ? "live" : "waiting";
    const updated: Source = {
      ...source,
      name: name ?? source.name,
      enabled: isEnabled,
      status: isEnabled ? received : "disconnected",
    };
    return replaceSource(
      store,
      scope && updated.kind === "github" && updated.github.via === "app"
        ? { ...updated, github: { ...updated.github, scope } }
        : updated
    );
  },
  "sources.remove": (store, { id }) => {
    findSource("sources.remove", store, id);
    store.sources = store.sources.filter((candidate) => candidate.id !== id);
    return { id };
  },
  "deliveries.list": (store, { sourceId }) => ({
    items: store.deliveries.filter(
      (delivery) => delivery.sourceId === sourceId
    ),
    nextCursor: null,
  }),
} satisfies Partial<HandlersOf<DashboardOperations>>;
