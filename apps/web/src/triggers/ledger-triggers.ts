import { useQuery } from "@tanstack/react-query";
import { Option } from "effect";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { useLedgerPlaces } from "@/triggers/ledger-channels";
import { LEDGER_GITHUB } from "@/triggers/ledger-github-events";
import {
  chainIdOf,
  ledgerDraftOf,
  viewDraft,
} from "@/triggers/ledger-trigger-view";
import { ledgerTriggersApi } from "@/triggers/ledger-triggers-api";
import { type RunWords, STATUS_LABEL } from "@/triggers/trigger-runs";
import {
  type TriggerAccess,
  type TriggersBackend,
  triggerPaths,
} from "@/triggers/triggers-backend";
import { useLedgerRepositories } from "@/triggers/use-ledger-repositories";

const NOTHING: readonly never[] = [];

const NOTE = "A note to DM you, or type # to post it in a channel";

const SEND_WORDS: RunWords = {
  labels: {
    ...STATUS_LABEL,
    running: "Queued",
    done: "Sent",
    failed: "Not sent",
    unconfirmed: "Maybe sent",
  },
  statuses: ["running", "done", "failed", "unconfirmed"],
  working: "Sends in a moment",
};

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
  draftOf: ({ name, prompt, when }) =>
    Option.getOrNull(
      Option.map(
        ledgerDraftOf({ name, prompt: prompt.text, refs: prompt.refs, when }),
        viewDraft
      )
    ),
  features: new Set(["mentions"]),
  githubEvents: LEDGER_GITHUB,
  key: "ledger",
  layout: "dialog",
  paths: triggerPaths("/triggers"),
  runLink: (run) => {
    const chainId = chainIdOf(run);
    return chainId === null
      ? null
      : {
          label: "Open chain",
          to: { params: { chainId }, to: "/chains/$chainId" },
        };
  },
  runWords: SEND_WORDS,
  useAccess: useLedgerAccess,
  usePlaces: useLedgerPlaces,
  useRepositories: useLedgerRepositories,
};
