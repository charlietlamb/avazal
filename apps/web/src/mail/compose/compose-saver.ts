import {
  ComposeCreate,
  type ComposeDraft,
  type ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail/ai";
import { Schema } from "effect";
import { SAVE_DEBOUNCE_MS } from "@/mail/drafts/draft-autosave";

export type ComposeInput = typeof ComposeFields.Encoded;
export const composeInput = Schema.encodeSync(ComposeFields);
export const composeCreate = Schema.decodeSync(ComposeCreate);

export interface ComposeStore {
  readonly create: (fields: ComposeInput) => Promise<ComposeDraft>;
  readonly remove: (id: ComposeDraftId) => Promise<void>;
  readonly save: (id: ComposeDraftId, fields: ComposeInput) => Promise<unknown>;
}

export const EMPTY_COMPOSE: ComposeInput = {
  from: null,
  to: [],
  cc: [],
  bcc: [],
  subject: "",
  body: "",
  attachments: [],
};

export const isBlankCompose = (fields: ComposeInput) =>
  fields.to.length === 0 &&
  fields.cc.length === 0 &&
  fields.bcc.length === 0 &&
  fields.subject.trim() === "" &&
  fields.body.trim() === "" &&
  (fields.attachments ?? []).length === 0;

const sameFields = (left: ComposeInput, right: ComposeInput) =>
  JSON.stringify(left) === JSON.stringify(right);

export const makeComposeSaver = ({
  delayMs = SAVE_DEBOUNCE_MS,
  initial,
  onCreated,
  onError,
  store,
}: {
  readonly delayMs?: number;
  readonly initial: ComposeDraft | null;
  readonly onCreated: (draft: ComposeDraft) => void;
  readonly onError: (error: unknown) => void;
  readonly store: ComposeStore;
}) => {
  let id: ComposeDraftId | null = initial?.id ?? null;
  let saved = initial ? composeInput(initial) : EMPTY_COMPOSE;
  let latest = saved;
  let pending: ComposeInput | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();
  let touched = false;
  let closed = false;

  const persist = async (fields: ComposeInput) => {
    if (id === null) {
      if (isBlankCompose(fields)) {
        return;
      }
      const draft = await store.create(fields);
      id = draft.id;
      onCreated(draft);
    } else {
      await store.save(id, fields);
    }
    saved = fields;
  };

  const write = (fields: ComposeInput) => {
    const run = queue.then(() => persist(fields));
    queue = run.catch(() => undefined);
    return run;
  };

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flushPending = () => {
    cancel();
    const fields = pending;
    pending = null;
    return fields === null ? queue : write(fields);
  };

  const schedule = (fields: ComposeInput) => {
    if (closed || sameFields(fields, latest)) {
      return;
    }
    touched = true;
    latest = fields;
    pending = fields;
    cancel();
    timer = setTimeout(() => {
      flushPending().catch(onError);
    }, delayMs);
  };

  const flush = async (fields: ComposeInput = latest) => {
    latest = fields;
    pending = id === null || !sameFields(fields, saved) ? fields : pending;
    await flushPending();
    return id;
  };

  const leave = async () => {
    if (closed) {
      return;
    }
    await flushPending().catch(onError);
    if (touched && id !== null && isBlankCompose(latest)) {
      closed = true;
      await store.remove(id).catch(onError);
    }
  };

  const close = () => {
    cancel();
    pending = null;
    closed = true;
  };

  const discard = async () => {
    close();
    await queue;
    if (id !== null) {
      await store.remove(id);
    }
  };

  const unsaved = () => !(closed || sameFields(latest, saved));

  return { close, discard, flush, leave, schedule, unsaved };
};
