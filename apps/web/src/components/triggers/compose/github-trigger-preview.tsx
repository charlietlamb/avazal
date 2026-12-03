import {
  type GithubDraftReply,
  GithubDraftScope,
  type TriggerPreviewInput,
  type TriggerPreviewReply,
} from "@avazal/schema/ambient/triggers/github-draft";
import { Button } from "@avazal/ui/components/buttons/button";
import { hashKey, useMutation } from "@tanstack/react-query";
import { Schema } from "effect";
import { useState } from "react";
import { GithubDraftPicker } from "@/components/triggers/compose/github-draft-picker";
import { StatusDot } from "@/components/triggers/status-dot";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { githubDraftChoices } from "@/triggers/github-draft-choices";
import type { StatusTone } from "@/triggers/trigger-runs";
import { previewGithubTrigger } from "@/triggers/triggers-api";

const OUTCOME: Readonly<
  Record<TriggerPreviewReply["outcome"], { label: string; tone: StatusTone }>
> = {
  "would-link": { label: "Would link a PR", tone: "done" },
  "already-linked": { label: "PR already linked", tone: "done" },
  "no-match": { label: "No matching Todo item", tone: "skipped" },
  blocked: { label: "Preview blocked", tone: "failed" },
  unavailable: { label: "Preview unavailable", tone: "idle" },
};

const decodeScope = Schema.decodeUnknownOption(GithubDraftScope);

const previewMessage = ({
  failed,
  hasMerges,
  pending,
  scopeLabel,
  selected,
  unavailable,
}: {
  failed: boolean;
  hasMerges: boolean;
  pending: boolean;
  scopeLabel: string | null;
  selected: boolean;
  unavailable: boolean;
}) => {
  if (failed) {
    return "Couldn’t run preview. Try again.";
  }
  if (pending) {
    return "";
  }
  if (unavailable) {
    return "GitHub preview unavailable";
  }
  if (scopeLabel === null) {
    return "Select a repository, base branch, and task project.";
  }
  if (!hasMerges) {
    return "No recorded merges in this scope.";
  }
  return selected ? "" : "Choose a recorded merge to preview.";
};

export function GithubTriggerPreview({
  reply,
  pending,
  prompt,
}: {
  readonly reply: GithubDraftReply | null;
  readonly pending: boolean;
  readonly prompt: string;
}) {
  const [selected, setSelected] = useState<{
    key: string;
    selector: string;
  } | null>(null);
  const preview = useMutation({
    mutationFn: ({ input }: { input: TriggerPreviewInput; key: string }) =>
      previewGithubTrigger(input),
    meta: INLINE_ERRORS,
  });
  const key = hashKey([prompt, reply?.draft]);
  const choices = reply?.recordedMerges ?? [];
  const merge = choices.find(
    (choice) => selected?.key === key && choice.selector === selected.selector
  );
  const scope = decodeScope(reply?.draft);
  const { branch, project, repo } = githubDraftChoices(reply);
  const hasExactScope =
    scope._tag === "Some" &&
    scope.value.repositoryIds.length === 1 &&
    scope.value.baseRefs.length === 1;
  const scopeLabel =
    hasExactScope &&
    branch !== undefined &&
    project !== undefined &&
    repo !== undefined
      ? `${repo.label} · ${branch} · ${project.label}`
      : null;
  const current =
    !pending && hasExactScope && merge !== undefined && scopeLabel !== null;
  const shown =
    current &&
    preview.variables?.key === key &&
    preview.variables?.input.selector === merge.selector;
  const outcome =
    shown && preview.data !== undefined ? OUTCOME[preview.data.outcome] : null;
  const message = previewMessage({
    failed: shown && preview.isError,
    hasMerges: choices.length > 0,
    pending: pending || reply === null,
    scopeLabel,
    selected: merge !== undefined,
    unavailable: reply?.options === null,
  });
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <h3 className="font-medium text-ink text-label">Try it</h3>
        <p className="text-ink-muted text-xs">
          This read-only preview checks PR linking only. It won’t link a PR or
          change a Todo item’s status.
        </p>
        <p className="min-h-4 text-ink-muted text-xs">
          {!pending && scopeLabel !== null
            ? `Preview uses your selections: ${scopeLabel}.`
            : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <GithubDraftPicker
          choices={choices.map(({ label, selector }) => ({
            key: selector,
            label,
            value: selector,
          }))}
          disabled={pending}
          label="Recent GitHub event"
          onChange={(selector) => {
            preview.reset();
            setSelected({ key, selector });
          }}
          value={merge?.label}
        />
        <Button
          disabled={!current || preview.isPending}
          onClick={() => {
            if (current) {
              preview.mutate({
                input: { draft: scope.value, selector: merge.selector },
                key,
              });
            }
          }}
          size="compact-sm"
          variant="line"
        >
          Run preview
        </Button>
      </div>
      <div
        aria-live="polite"
        className="flex min-h-10 items-center rounded-lg border bg-raised px-3.5 py-2 text-ink-body text-xs"
      >
        {outcome === null ? (
          message
        ) : (
          <div className="flex items-center gap-2">
            <StatusDot tone={outcome.tone} />
            <span>{outcome.label}</span>
          </div>
        )}
      </div>
    </>
  );
}
