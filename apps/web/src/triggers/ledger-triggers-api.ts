import type { DescribeReply } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { NEW_GITHUB } from "@avazal/triggers/schema/github-when";
import { nameFrom } from "@avazal/triggers/schema/trigger-text";
import { Data, Option, Schema } from "effect";
import { ledger } from "@/ledger/api/ledger";
import { LedgerError } from "@/ledger/api/ledger-error";
import { ApiError } from "@/lib/network/api";
import { decodeRun } from "@/triggers/ledger-run-source";
import {
  decodeTrigger,
  encodeDraft,
  fireIdOf,
  requireLedgerDraft,
  runView,
  triggerView,
} from "@/triggers/ledger-trigger-view";
import { AVAZAL } from "@/triggers/trigger-draft";
import type { TriggersApi } from "@/triggers/triggers-api";

const refusalOf = Schema.decodeUnknownOption(
  Schema.Struct({ hint: Schema.String })
);

const explained = (error: unknown) => {
  if (!(error instanceof LedgerError)) {
    throw error;
  }
  throw Option.match(refusalOf(error.body), {
    onNone: () => error,
    onSome: ({ hint }) =>
      new ApiError(error.operation, error.status, { message: hint }),
  });
};

const saved = (pending: Promise<unknown>) =>
  pending.then((trigger) => triggerView(decodeTrigger(trigger)), explained);

const draftInput = (draft: TriggerDraft) =>
  encodeDraft(requireLedgerDraft(draft));

class LedgerTriggerHasNoAgent extends Data.TaggedError(
  "LedgerTriggerHasNoAgent"
)<{
  readonly message: string;
}> {}

const unsupported = () =>
  Promise.reject(
    new LedgerTriggerHasNoAgent({
      message: "Ledger triggers send you a DM; they have no agent.",
    })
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

export const ledgerTriggersApi: TriggersApi = {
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
