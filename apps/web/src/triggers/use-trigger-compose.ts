import { GMAIL_RESULT } from "@avazal/ledger/schema/trigger";
import type {
  DescribeInput,
  DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import type {
  TriggerAgent,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { nameFrom } from "@avazal/triggers/schema/trigger-text";
import { useForm, useStore } from "@tanstack/react-form";
import { hashKey, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { agentOptions, fitsScope } from "@/agents/composer/agent-choices";
import { toAppError } from "@/errors/app-error";
import { hasStatus } from "@/lib/network/api";
import { EMPTY_PROMPT, type PromptValue } from "@/prompt/prompt-dom";
import { usePromptInput } from "@/prompt/use-prompt-input";
import { useGmailDelivery } from "@/triggers/gmail-trigger";
import {
  ledgerConditionField,
  ledgerConditionForDraft,
} from "@/triggers/ledger-condition";
import {
  newValues,
  runnableAgent,
  type TriggerValues,
  withScope,
} from "@/triggers/trigger-draft";
import { isWorkspaceDraft, type Trigger } from "@/triggers/trigger-model";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import {
  saveFailure,
  useSavePrompt,
  useTriggerQueries,
} from "@/triggers/triggers-queries";
import { usePromptSources } from "@/triggers/use-prompt-sources";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";
import {
  findSource,
  NO_WHEN,
  type WhenValues,
  withPromptReads,
} from "@/triggers/when-values";

const SETTLE_MS = 600;

const NEEDS_SOURCE = "Pick what starts it";

const promptReady = (value: PromptValue, gmail: boolean) =>
  value.text.trim() !== "" && (!gmail || value.refs.length === 0);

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

const same = (a: unknown, b: unknown) => hashKey([a]) === hashKey([b]);

function useStructure(
  asked: DescribeInput | null,
  typed: DescribeInput | null,
  dismissed: ReadonlySet<string>
) {
  const structure = useQuery(useTriggerQueries().describe(asked));
  const reply = asked === null ? null : (structure.data ?? null);
  const fresh =
    asked === null
      ? typed === null
      : same(asked, typed) &&
        !structure.isPlaceholderData &&
        !structure.isFetching;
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
  readonly onSaved?: (trigger: Trigger) => void;
  readonly ownerId?: string | null;
  readonly values: TriggerValues | null;
}

const composeStart = (
  saved: TriggerValues | null,
  linked: string | undefined
): PromptValue | undefined =>
  saved?.prompt ??
  (linked === undefined ? undefined : { refs: [], text: linked });

export function useTriggerCompose({
  id,
  linked,
  onSaved,
  ownerId = null,
  values: saved,
}: ComposeStart) {
  const navigate = useNavigate();
  const { copy, draftOf, ledgerCatalog, paths } = useTriggersBackend();
  const condition = ledgerConditionField(
    ledgerCatalog?.semanticReady === true,
    saved?.condition
  );
  const savedGmail = findSource(saved?.when ?? NO_WHEN, "GmailReceived");
  const form = useForm({
    defaultValues: {
      edited: undefined as string | undefined,
    },
  });
  const { edited } = useStore(form.store, ({ values }) => values);
  const conditionDraft = ledgerConditionForDraft(condition, edited);
  const { credentials, zoneOf } = useTriggerMeta();
  const [scope, setScope] = useState<TriggerScope>(saved?.scope ?? "personal");
  const [agentPin, setAgentPin] = useState<TriggerAgent | null>(null);
  const [when, setWhen] = useState<WhenValues>(saved?.when ?? NO_WHEN);
  const gmail = findSource(when, "GmailReceived");
  const savedRoute =
    savedGmail === undefined ? undefined : saved?.routes[0]?._tag;
  const gmailDelivery = useGmailDelivery(
    gmail !== undefined,
    savedRoute === "Me"
  );
  const deliveryReady = (value: PromptValue) =>
    (savedRoute === "InAvazal" && value.text === GMAIL_RESULT) ||
    (gmailDelivery !== "pending" && gmailDelivery !== "blocked");
  const readyMailbox =
    ledgerCatalog?.source === "catalog"
      ? ledgerCatalog.gmailMailbox
      : undefined;
  const gmailAvailable =
    gmail === undefined ||
    readyMailbox?.id === gmail.mailboxId ||
    savedGmail?.mailboxId === gmail.mailboxId;
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const sources = usePromptSources(scope, gmail === undefined);
  const fields = useTriggerFields(scope);
  const save = useSavePrompt(id);
  const start = composeStart(saved, linked);
  const [settled, setSettled] = useState<PromptValue | null>(start ?? null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shared = credentials
    .filter((credential) => credential.shared)
    .map((credential) => credential.id);
  const current = saved === null ? null : draftOf(saved);
  const agents = agentOptions(credentials);

  const unchanged = (value: PromptValue) =>
    saved !== null && same(value, saved.prompt);

  const inputOf = (value: PromptValue | null): DescribeInput | null =>
    value === null || value.text.trim() === "" || unchanged(value)
      ? null
      : {
          refs: value.refs,
          scope,
          text: value.text,
          ...(current !== null && isWorkspaceDraft(current) ? { current } : {}),
        };

  const composed = (
    reply: DescribeReply | null,
    value: PromptValue
  ): TriggerValues => {
    const { condition: _, ...base } = saved ?? newValues(scope);
    const scoped = withScope(
      {
        ...base,
        ...(gmail === undefined ? conditionDraft : {}),
        ...(reply?._tag === "Drafted"
          ? {
              routes: reply.draft.routes ?? base.routes,
              sensitivity: reply.draft.sensitivity ?? base.sensitivity,
            }
          : {}),
        ...(agentPin === null ? {} : { agent: agentPin }),
        name: unchanged(value) ? base.name : nameFrom(value.text),
        prompt: value,
        when: withPromptReads(when, value.refs),
      },
      scope,
      shared
    );
    return {
      ...scoped,
      agent: runnableAgent(scoped.agent, agents.filter(fitsScope(scope))),
    };
  };

  const reset = () => {
    setAgentPin(null);
    form.reset();
    setWhen(saved?.when ?? NO_WHEN);
    setDismissed(new Set());
  };

  const settle = (value: PromptValue, wait = SETTLE_MS) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSettled(value), wait);
  };

  const submit = (value: PromptValue) => {
    if (
      save.isPending ||
      !deliveryReady(value) ||
      !gmailAvailable ||
      !promptReady(value, gmail !== undefined)
    ) {
      return;
    }
    clearTimeout(timer.current);
    setSettled(value);
    save.mutate(
      {
        input: inputOf(value),
        draftFor: (reply) =>
          reply?._tag === "Clarify" ? null : draftOf(composed(reply, value)),
      },
      {
        onSuccess: (trigger) => {
          if (trigger === null) {
            return;
          }
          if (id === null) {
            prompt.actions.clear();
            reset();
          }
          if (onSaved !== undefined) {
            onSaved(trigger);
            return;
          }
          navigate({
            replace: id === null,
            search: id === null ? {} : { trigger: trigger.id },
            to: paths.list,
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
    placeholder: gmail === undefined ? copy.compose : "A note to DM you…",
    sources,
  });

  const live = prompt.state.value;
  const { clarify, failure, fresh, reply, unsupported } = useStructure(
    inputOf(settled),
    inputOf(live),
    dismissed
  );
  const values = composed(reply, live);
  const draft = draftOf(values);

  const savedCondition = saved?.condition;
  const untouched =
    unchanged(live) && agentPin === null && values.condition === savedCondition;
  const ready =
    gmailAvailable &&
    deliveryReady(live) &&
    when.sources.length > 0 &&
    promptReady(live, gmail !== undefined) &&
    (!fresh || (draft !== null && clarify === null));

  return {
    state: {
      condition,
      editedCondition: edited,
      clarify: when.sources.length === 0 ? NEEDS_SOURCE : clarify,
      dirty: saved !== null && !(same(when, saved.when) && untouched),
      failure: saveFailure(save) ?? failure,
      fresh,
      gmail: gmail !== undefined,
      gmailBlocked: gmailDelivery === "blocked" && !deliveryReady(live),
      savedGmail: savedGmail !== undefined,
      ready: !save.isPending && ready,
      saving: save.isPending,
      scope,
      unsupported,
      values,
    },
    actions: {
      dismiss: (phrase: string) =>
        setDismissed((existing) => new Set(existing).add(phrase)),
      discard: () => {
        prompt.actions.load(saved?.prompt ?? EMPTY_PROMPT);
        reset();
      },
      pick: (value: PromptValue, picked: WhenValues) => {
        prompt.actions.load(value);
        setWhen(picked);
        settle(value, 0);
      },
      pinAgent: setAgentPin,
      scope: (next: TriggerScope) => {
        setScope(next);
        setWhen(NO_WHEN);
      },
      when: setWhen,
      condition: (next: string) => form.setFieldValue("edited", next),
      submit: () => submit(live),
    },
    meta: {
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
