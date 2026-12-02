import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import type {
  ComposeDescribeInput,
  ComposeDescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import {
  type GithubDraftReply,
  wantsGithubMerge,
} from "@avazal/schema/ambient/triggers/github-draft";
import {
  nameFrom,
  type TriggerAgent,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { hashKey, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { agentOptions, fitsScope } from "@/agents/composer/agent-choices";
import { toAppError } from "@/errors/app-error";
import { hasStatus } from "@/lib/network/api";
import { EMPTY_PROMPT, type PromptValue } from "@/prompt/prompt-dom";
import { usePromptInput } from "@/prompt/use-prompt-input";
import {
  draftOf,
  newValues,
  runnableAgent,
  type TriggerValues,
  valuesOf,
  withScope,
} from "@/triggers/trigger-draft";
import {
  describeQuery,
  saveFailure,
  useSavePrompt,
} from "@/triggers/triggers-queries";
import { useGithubTriggerDraft } from "@/triggers/use-github-trigger-draft";
import { usePromptSources } from "@/triggers/use-prompt-sources";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

const SETTLE_MS = 600;

const failureOf = (error: unknown) => {
  if (hasStatus(error, 403)) {
    return "Triggers aren't on for this workspace yet.";
  }
  const appError = toAppError(error);
  if (appError._tag === "RateLimited") {
    const seconds = Math.max(1, Math.ceil(appError.retryAfterSeconds ?? 60));
    return `Reading too many rules just now. Try again in ${seconds}s.`;
  }
  return "Couldn't read that rule. Keep typing or try again.";
};

const samePrompt = (a: PromptValue, b: PromptValue) =>
  hashKey([a]) === hashKey([b]);

function useStructure(
  asked: ComposeDescribeInput | null,
  typed: ComposeDescribeInput | null,
  dismissed: ReadonlySet<string>
) {
  const structure = useQuery(describeQuery(asked));
  const reply = asked === null ? null : (structure.data ?? null);
  const fresh =
    asked === null
      ? typed === null
      : hashKey([asked]) === hashKey([typed]) &&
        !structure.isPlaceholderData &&
        !structure.isFetching &&
        !structure.isError;
  return {
    clarify: fresh && reply?._tag === "Clarify" ? reply.question : null,
    failure:
      typed !== null && structure.isError ? failureOf(structure.error) : null,
    fresh,
    reply,
    unsupported:
      reply?._tag === "Drafted"
        ? reply.unsupported.filter((phrase) => !dismissed.has(phrase))
        : [],
  };
}

export interface ComposeStart {
  readonly id: TriggerId | null;
  readonly linked?: string;
  readonly ownerId?: string | null;
  readonly values: TriggerValues | null;
}

export function useTriggerCompose({
  id,
  linked,
  ownerId = null,
  values: saved,
}: ComposeStart) {
  const navigate = useNavigate();
  const { admin, credentials, zoneOf } = useTriggerMeta();
  const [scope, setScope] = useState<TriggerScope>(saved?.scope ?? "personal");
  const [agentPin, setAgentPin] = useState<TriggerAgent | null>(null);
  const [sensitivityPin, setSensitivityPin] =
    useState<TriggerSensitivity | null>(null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const github = useGithubTriggerDraft();
  const isGithub = (text: string) => id === null && wantsGithubMerge(text);
  const sources = usePromptSources(scope);
  const fields = useTriggerFields(scope);
  const save = useSavePrompt(id);
  const start =
    saved?.prompt ??
    (linked === undefined ? undefined : { refs: [], text: linked });
  const [settled, setSettled] = useState<PromptValue | null>(start ?? null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shared = credentials
    .filter((credential) => credential.shared)
    .map((credential) => credential.id);
  const current = saved === null ? null : draftOf(saved);
  const agents = agentOptions(credentials);

  const unchanged = (value: PromptValue) =>
    saved !== null && scope === saved.scope && samePrompt(value, saved.prompt);

  const inputOf = (value: PromptValue | null): ComposeDescribeInput | null =>
    value === null || value.text.trim() === "" || unchanged(value)
      ? null
      : {
          refs: value.refs,
          scope,
          text: value.text,
          ...(current === null ? {} : { current }),
          ...(isGithub(value.text) ? { currentGithub: github.draft } : {}),
        };

  const composed = (reply: ComposeDescribeReply | null, value: PromptValue) => {
    const base =
      reply?._tag === "Drafted"
        ? valuesOf(reply.draft)
        : (saved ?? { ...newValues(scope), routes: [] });
    const name =
      saved !== null && unchanged(value) ? saved.name : nameFrom(value.text);
    const scoped = withScope(
      {
        ...base,
        ...(agentPin === null ? {} : { agent: agentPin }),
        ...(sensitivityPin === null ? {} : { sensitivity: sensitivityPin }),
        name,
        prompt: value,
        scope,
      },
      scope,
      shared
    );
    return {
      ...scoped,
      agent: runnableAgent(scoped.agent, agents.filter(fitsScope(scope))),
    };
  };

  const settle = (value: PromptValue, wait = SETTLE_MS) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSettled(value), wait);
  };

  const submit = (value: PromptValue) => {
    if (value.text.trim() === "" || save.isPending || isGithub(value.text)) {
      return;
    }
    clearTimeout(timer.current);
    setSettled(value);
    save.mutate(
      {
        input: inputOf(value),
        draftFor: (reply) =>
          reply === null || reply._tag === "Drafted"
            ? draftOf(composed(reply, value))
            : null,
      },
      {
        onSuccess: (trigger) => {
          if (trigger === null) {
            return;
          }
          if (id === null) {
            prompt.actions.clear();
            setAgentPin(null);
            setSensitivityPin(null);
            setDismissed(new Set());
          }
          navigate({
            replace: id === null,
            search: id === null ? {} : { trigger: trigger.id },
            to: "/settings/triggers",
          });
        },
      }
    );
  };

  const prompt = usePromptInput({
    autoFocus: linked !== undefined || saved !== null,
    initial: start,
    label: "Describe a trigger",
    onChange: (value) => settle(value),
    onSubmit: submit,
    placeholder: "Describe what should happen and when…",
    sources,
  });

  const live = prompt.state.value;
  const blank = live.text.trim() === "";
  const { clarify, failure, fresh, reply, unsupported } = useStructure(
    inputOf(settled),
    inputOf(live),
    dismissed
  );
  const values = composed(reply, live);
  const draft = draftOf(values);
  const githubMode = isGithub(live.text);
  const githubReply: GithubDraftReply | null =
    reply !== null && reply._tag === "GithubDraft" ? reply : null;

  return {
    state: {
      clarify,
      dirty:
        saved !== null &&
        !(unchanged(live) && agentPin === null && sensitivityPin === null),
      failure: saveFailure(save) ?? failure,
      fresh,
      github: githubMode
        ? {
            reply: githubReply,
            actions: github.actions,
          }
        : null,
      ready:
        !(blank || save.isPending || githubMode) &&
        (!fresh || (draft !== null && clarify === null)),
      saving: save.isPending,
      scope,
      unsupported,
      values,
    },
    actions: {
      dismiss: (phrase: string) =>
        setDismissed((current) => new Set(current).add(phrase)),
      discard: () => {
        prompt.actions.load(saved?.prompt ?? EMPTY_PROMPT);
        github.actions.reset();
        setAgentPin(null);
        setSensitivityPin(null);
        setDismissed(new Set());
        setScope(saved?.scope ?? "personal");
      },
      pick: (value: PromptValue) => {
        prompt.actions.load(value);
        settle(value, 0);
      },
      pinAgent: setAgentPin,
      pinSensitivity: setSensitivityPin,
      scope: (next: TriggerScope) => {
        if (next === "personal" || admin) {
          setScope(next);
        }
      },
      submit: () => submit(live),
    },
    meta: {
      admin,
      agents,
      editing: id !== null,
      fields,
      sources,
      zone: zoneOf(ownerId),
    },
    prompt,
  };
}

export type TriggerCompose = ReturnType<typeof useTriggerCompose>;
