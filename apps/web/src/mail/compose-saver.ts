import type {
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail-ai";

const SAVE_DEBOUNCE_MS = 600;

export interface ComposeStore {
  readonly create: (fields: ComposeFields) => Promise<ComposeDraft>;
  readonly remove: (id: ComposeDraftId) => Promise<void>;
  readonly save: (
    id: ComposeDraftId,
    fields: ComposeFields
  ) => Promise<unknown>;
}

export const EMPTY_COMPOSE: ComposeFields = {
  to: [],
  cc: [],
  bcc: [],
  subject: "",
  body: "",
};

export const isBlankCompose = (fields: ComposeFields) =>
  fields.to.length === 0 &&
  fields.cc.length === 0 &&
  fields.bcc.length === 0 &&
  fields.subject.trim() === "" &&
  fields.body.trim() === "";

const sameFields = (left: ComposeFields, right: ComposeFields) =>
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
  let saved: ComposeFields = initial ?? EMPTY_COMPOSE;
  let latest = saved;
  let pending: ComposeFields | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();
  let touched = false;
  let closed = false;

  const persist = async (fields: ComposeFields) => {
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

  const write = (fields: ComposeFields) => {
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

  const schedule = (fields: ComposeFields) => {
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

  const flush = async (fields: ComposeFields = latest) => {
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

  return { close, discard, flush, leave, schedule };
};
