import { GMAIL_RESULT } from "@avazal/ledger/schema/trigger";
import { useQuery } from "@tanstack/react-query";
import { Option } from "effect";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { useLedgerPlaces } from "@/triggers/ledger-channels";
import { LEDGER_GITHUB } from "@/triggers/ledger-github-events";
import { ledgerRunLink } from "@/triggers/ledger-run-source";
import { ledgerDraftOf, viewDraft } from "@/triggers/ledger-trigger-view";
import { ledgerTriggersApi } from "@/triggers/ledger-triggers-api";
import { useLedgerWhenChannels } from "@/triggers/ledger-when-channels";
import { type RunWords, STATUS_LABEL } from "@/triggers/trigger-runs";
import {
  type TriggerAccess,
  type TriggersBackend,
  triggerPaths,
} from "@/triggers/triggers-backend";
import { useLedgerRepositories } from "@/triggers/use-ledger-repositories";

const NOTHING: readonly never[] = [];

const NOTE = "A note to DM you, or type # to post it in a channel";

const SEND_WORDS = {
  labelOf: (run, status) =>
    status === "done" && run.report?.summary === GMAIL_RESULT
      ? "Recorded"
      : undefined,
  labels: {
    ...STATUS_LABEL,
    running: "Queued",
    done: "Sent",
    failed: "Not sent",
    unconfirmed: "Maybe sent",
  },
  working: "Sends in a moment",
} satisfies RunWords;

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
  copy: {
    compose: `${NOTE}…`,
    noRuns: "No runs yet. It sends the next time it fires.",
    prompt: NOTE,
    promptLabel: "Note",
  },
  draftOf: ({ condition, name, prompt, routes, scope, when }) =>
    Option.getOrNull(
      Option.map(
        ledgerDraftOf({
          ...(condition === undefined ? {} : { condition }),
          name,
          prompt: prompt.text,
          refs: prompt.refs,
          routes,
          scope,
          when,
        }),
        viewDraft
      )
    ),
  features: new Set(["mentions", "team"]),
  githubEvents: LEDGER_GITHUB,
  key: "ledger",
  layout: "dialog",
  paths: triggerPaths("/triggers"),
  runLink: ledgerRunLink,
  runWords: SEND_WORDS,
  useAccess: useLedgerAccess,
  usePlaces: useLedgerPlaces,
  useWhenChannels: useLedgerWhenChannels,
  useRepositories: useLedgerRepositories,
};
