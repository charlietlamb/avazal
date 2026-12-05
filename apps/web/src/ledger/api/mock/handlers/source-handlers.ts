import type { Source } from "@/ledger/api/contract/source";
import { found, type Handlers, nextId } from "@/ledger/api/mock/handler";
import { charlie } from "@/ledger/api/mock/seed/people";

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const SECRET_HINT_LENGTH = 4;

const signingSecret = () => `whsec_${crypto.randomUUID().replaceAll("-", "")}`;

const secretHint = (secret: string) => secret.slice(-SECRET_HINT_LENGTH);

export const sourceHandlers = {
  "sources.list": (store) => ({ items: store.sources }),
  "sources.catalog": (store) => ({ items: store.catalog }),
  "sources.get": (store, { id }) =>
    found(
      "sources.get",
      store.sources.find((source) => source.id === id),
      id
    ),
  "sources.create": (store, { kind, name }) => {
    const secret = signingSecret();
    const source: Source = {
      id: nextId("src"),
      kind,
      name,
      status: "waiting",
      owner: charlie,
      visibility: "workspace",
      createdAt: new Date().toISOString(),
      webhook:
        kind === "webhook"
          ? {
              url: `https://in.avazal.com/w/autumn/${slug(name)}`,
              secretHint: secretHint(secret),
              fields: [],
            }
          : undefined,
    };
    store.sources = [...store.sources, source];
    return { ...source, secret };
  },
  "sources.rotateSecret": (store, { id }) => {
    const source = found(
      "sources.rotateSecret",
      store.sources.find((candidate) => candidate.id === id),
      id
    );
    const secret = signingSecret();
    const rotated: Source = source.webhook
      ? {
          ...source,
          webhook: { ...source.webhook, secretHint: secretHint(secret) },
        }
      : source;
    store.sources = store.sources.map((candidate) =>
      candidate.id === id ? rotated : candidate
    );
    return { ...rotated, secret };
  },
  "deliveries.list": () => ({ items: [] }),
} satisfies Partial<Handlers>;
