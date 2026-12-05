import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import { API_ORIGIN } from "@avazal/schema/public/endpoints";
import { PublicApi } from "@avazal/schema/public/public-api";
import { OpenApi } from "@effect/platform";

interface ComponentSchema {
  readonly description?: string;
  readonly pattern?: string;
}

export interface Spec {
  readonly components: {
    readonly schemas: Readonly<Record<string, ComponentSchema>>;
  };
}

interface Operation {
  readonly description: string;
  readonly operationId: string;
  readonly summary: string;
}

interface Tag {
  readonly name: string;
}

const TITLES: Readonly<Record<string, string>> = {
  "search.query": "Search",
  "search.resolve": "Resolve Links",
  "inbox.next": "Next Prompt",
  "documents.revisions": "List Revisions",
  "events.find_time": "Find Time",
  "runs.status": "Get Run Status",
  "runs.ask": "Ask Person",
  "runs.answer": "Answer Ask",
  "asks.reply": "Reply to Ask",
};

const LABELS: Readonly<Record<string, string>> = {
  me: "profile",
};

const SINGULAR: Readonly<Record<string, string>> = {
  people: "person",
  settings: "settings",
};

const WORD_START = /\b\w/g;
const PLURAL = /s$/;
const CODE_SPAN = /(`[^`]*`)/;
const MDX_SYNTAX = /[<>{}]/g;
const ARTICLE = /\b(a|an) /g;

const titleCase = (text: string) =>
  text
    .replaceAll("_", " ")
    .replace(WORD_START, (letter) => letter.toUpperCase());

const label = (concept: string) => LABELS[concept] ?? concept;

const singular = (concept: string) =>
  SINGULAR[concept] ?? label(concept).replace(PLURAL, "");

export const titleOf = (operationId: string) => {
  const [concept = "", verb = ""] = operationId.split(".");
  const noun = verb === "list" ? label(concept) : singular(concept);
  return TITLES[operationId] ?? titleCase(`${verb} ${noun}`);
};

const mdxText = (markdown: string) =>
  markdown
    .split(CODE_SPAN)
    .map((part, index) =>
      index % 2 === 0 ? part.replace(MDX_SYNTAX, "\\$&") : part
    )
    .join("");

const plain = (text: string) => text.toLowerCase().replace(ARTICLE, "");

const pageMetadata = ({ operationId, summary }: Operation) => {
  const title = titleOf(operationId);
  return {
    title,
    description: plain(summary) === plain(title) ? "" : summary,
  };
};

const withReferencePages = (spec: OpenApi.OpenAPISpec) => ({
  ...spec,
  tags: (spec.tags as readonly Tag[]).map((tag) => ({
    ...tag,
    "x-group": titleCase(label(tag.name)),
  })),
  paths: Object.fromEntries(
    Object.entries(spec.paths).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(item).map(([method, value]) => {
          const operation = value as Operation;
          return [
            method,
            {
              ...operation,
              "x-mint": {
                metadata: pageMetadata(operation),
                content: mdxText(operation.description),
              },
            },
          ];
        })
      ),
    ])
  ),
});

const LEDGER_ORIGIN = "https://ledger.avazal.com";

const referenceSpec = (
  spec: OpenApi.OpenAPISpec,
  url: string,
  description: string
) => ({
  ...withReferencePages(spec),
  servers: [{ url, description }],
});

export const specOf = () =>
  referenceSpec(OpenApi.fromApi(PublicApi), API_ORIGIN, "Avazal");

export const ledgerSpecOf = () =>
  referenceSpec(OpenApi.fromApi(LedgerApi), LEDGER_ORIGIN, "Avazal Ledger");
