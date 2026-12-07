import type { DescribeReply } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { NEW_GITHUB } from "@avazal/triggers/schema/github-when";
import { nameFrom } from "@avazal/triggers/schema/trigger-text";
import { useQuery } from "@tanstack/react-query";
import { Option, Schema } from "effect";
import { ledger } from "@/ledger/api/ledger";
import { LedgerError } from "@/ledger/api/ledger-error";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { ApiError } from "@/lib/network/api";
import {
  decodeRun,
  decodeTrigger,
  encodeDraft,
  fireIdOf,
  ledgerDraftOf,
  requireLedgerDraft,
  runView,
  triggerView,
  viewDraft,
} from "@/triggers/ledger-trigger-view";
import { AVAZAL } from "@/triggers/trigger-draft";
import type { TriggersApi } from "@/triggers/triggers-api";
import {
  type TriggerAccess,
  type TriggersBackend,
  triggerPaths,
} from "@/triggers/triggers-backend";

const Refusal = Schema.Struct({
  hint: Schema.String,
  problems: Schema.optional(Schema.Array(Schema.String)),
});

const refusalOf = Schema.decodeUnknownOption(Refusal);

const explained = (error: unknown) => {
  if (!(error instanceof LedgerError)) {
    throw error;
  }
  throw Option.match(refusalOf(error.body), {
    onNone: () => error,
    onSome: ({ hint, problems = [] }) =>
      new ApiError(error.operation, error.status, {
        message: [...problems, hint].join(" "),
      }),
  });
};

const saved = (pending: Promise<unknown>) =>
  pending.then((trigger) => triggerView(decodeTrigger(trigger)), explained);

const draftInput = (draft: TriggerDraft) =>
  encodeDraft(requireLedgerDraft(draft));

const unsupported = () =>
  Promise.reject(
    new Error("Ledger triggers send you a DM; they have no agent.")
  );

const update = async (id: TriggerId, draft: TriggerDraft) => {
  const { origin } = await ledger("triggers.get", { id });
  return saved(
    ledger("triggers.update", {
      id,
      draft: {
        ...draftInput(draft),
        ...(origin === undefined ? {} : { origin }),
      },
    })
  );
};

const describe = async ({
  current,
  text,
}: Parameters<TriggersApi["describe"]>[0]): Promise<DescribeReply> => ({
  _tag: "Drafted",
  draft: {
    ...(current ?? {
      agent: AVAZAL,
      name: nameFrom(text),
      routes: [{ _tag: "Me" }],
      scope: "personal",
      when: { sources: [NEW_GITHUB], fitsPrompt: false },
    }),
    prompt: text,
  },
  notes: [],
  unsupported: [],
});

const ledgerTriggersApi: TriggersApi = {
  list: async () =>
    (await ledger("triggers.list", {})).items.map((trigger) =>
      triggerView(decodeTrigger(trigger))
    ),
  create: (draft) => saved(ledger("triggers.create", draftInput(draft))),
  update,
  toggle: (id, enabled) => saved(ledger("triggers.update", { id, enabled })),
  reconnect: unsupported,
  remove: async (id) => {
    await ledger("triggers.delete", { id });
  },
  pastMatches: async () => [],
  notAMatch: async () => undefined,
  matchLevels: async () => ({
    strict: 0,
    standard: 0,
    relaxed: 0,
    unscored: 0,
  }),
  runs: async () =>
    (await ledger("runs.list", {})).items.map((run) => runView(decodeRun(run))),
  skips: async () => [],
  runNow: unsupported,
  retry: async (runId) => {
    const run = await ledger("runs.retry", { id: fireIdOf(runId) }).catch(
      explained
    );
    return { runId: runView(decodeRun(run)).id };
  },
  undo: async () => undefined,
  describe,
};

const NOTHING: readonly never[] = [];

function useLedgerAccess(): TriggerAccess {
  const { data, isPending } = useQuery(sessionOptions());
  const viewer = data?.person ?? null;
  return {
    admin: data !== undefined && data.role !== "member",
    credentials: NOTHING,
    loading: isPending,
    ownerOf: (userId) => (userId === viewer?.id ? viewer : null),
    userId: viewer?.id ?? null,
  };
}

export const ledgerTriggers: TriggersBackend = {
  api: ledgerTriggersApi,
  draftOf: ({ name, prompt, when }) =>
    Option.getOrNull(
      Option.map(ledgerDraftOf({ name, prompt: prompt.text, when }), viewDraft)
    ),
  features: new Set(["chain"]),
  key: "ledger",
  paths: triggerPaths("/triggers"),
  useAccess: useLedgerAccess,
  usePlaces: () => ({ channels: NOTHING, lists: NOTHING, people: NOTHING }),
  useRepositories: () => NOTHING,
};
