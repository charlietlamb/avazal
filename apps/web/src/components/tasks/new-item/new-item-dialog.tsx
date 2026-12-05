import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import { CaretRightIcon } from "@phosphor-icons/react";
import {
  type Dispatch,
  type SetStateAction,
  useId,
  useRef,
  useState,
} from "react";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { MessageSearchPicker } from "@/components/tasks/messages/message-search-picker";
import { ItemAttach } from "@/components/tasks/new-item/item-attach";
import { ItemLinks } from "@/components/tasks/new-item/item-links";
import { ItemPills } from "@/components/tasks/new-item/item-pills";
import { ListCrumb } from "@/components/tasks/new-item/list-crumb";
import { useCreateItem } from "@/components/tasks/new-item/use-create-item";
import { TasksContext, useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";
import {
  draftValues,
  EMPTY_DRAFT,
  type ItemDraft,
  itemDrafts,
  itemFields,
  type TodoList,
} from "@/tasks/new-item/item-draft";

const TEXT =
  "min-w-0 disabled:text-ink-faint read-only:text-ink-faint [overflow-wrap:anywhere]";

const failureOf = (
  loadFailed: boolean,
  readOnly: boolean,
  createFailed: boolean
) => {
  if (loadFailed) {
    return { title: "Couldn’t load this list", reason: "Try again later." };
  }
  if (readOnly) {
    return { title: "This list is read-only", reason: "Pick another list." };
  }
  return createFailed
    ? {
        title: "Couldn’t create the item",
        reason: "Slack didn’t accept it. Create item tries again.",
      }
    : null;
};

function NewItemForm({
  draft,
  list,
  loadFailed,
  loading,
  onCreated,
  onDismiss,
  onList,
  setDraft,
}: {
  readonly draft: ItemDraft;
  readonly list: TodoList;
  readonly loadFailed: boolean;
  readonly loading: boolean;
  readonly onCreated: () => void;
  readonly onDismiss: () => void;
  readonly onList: (list: TodoList) => void;
  readonly setDraft: Dispatch<SetStateAction<ItemDraft>>;
}) {
  const { source } = useTasks("source");
  const title = useRef<HTMLTextAreaElement>(null);
  const context = useRef<HTMLTextAreaElement>(null);
  const create = useCreateItem();
  const fields = itemFields(source.fields, loading);
  const readOnly = !(loading || source.capabilities.create);
  const values = loading || readOnly ? null : draftValues(draft, source.fields);
  const [more, setMore] = useState(false);
  const moreLabel = useId();
  const pending = create.isPending;
  const again = () => {
    showTodoToast({ id: "todo:created", title: `Created “${draft.title}”` });
    setDraft((current) => ({ ...EMPTY_DRAFT, values: current.values }));
    title.current?.focus();
  };
  const submit = (andOpen: boolean) => {
    if (values !== null && !pending) {
      create.mutate(
        { andOpen, draft, values },
        { onSuccess: more && !andOpen ? again : onCreated }
      );
    }
  };
  useShortcut("alt+enter", {
    meta: true,
    disabled: values === null || pending,
    onTrigger: () => submit(true),
  });
  const failure = failureOf(loadFailed, readOnly, create.isError);
  const edit = (patch: Partial<ItemDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  return (
    <DialogFrame
      data-design="todo-new-item-dialog"
      initialFocus={title}
      onClose={onDismiss}
      pending={pending}
      width="details"
    >
      <DialogFrame.Header className="h-6 items-center gap-1.5">
        <ListCrumb disabled={pending} list={list} onList={onList} />
        <CaretRightIcon className="size-3 shrink-0 text-ink-ghost" />
        <DialogFrame.Title className="min-w-0 flex-1 font-medium text-ink-secondary text-label">
          New item
        </DialogFrame.Title>
        <DialogFrame.Close disabled={pending} />
      </DialogFrame.Header>
      <div className="flex min-h-26 flex-col gap-1">
        <Textarea
          aria-label="Item title"
          className={`${TEXT} font-semibold text-ink text-lead leading-6`}
          onChange={(event) => edit({ title: event.currentTarget.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.metaKey) {
              event.preventDefault();
              if (context.current === null) {
                submit(false);
              } else {
                context.current.focus();
              }
            }
          }}
          placeholder="Item title"
          readOnly={pending}
          ref={title}
          rows={1}
          value={draft.title}
          variant="composer"
        />
        {fields.context === undefined ? null : (
          <Textarea
            aria-label={fields.context.name}
            className={`${TEXT} text-ink-body text-label leading-5`}
            disabled={pending || loading}
            onChange={(event) => edit({ context: event.currentTarget.value })}
            placeholder="Add context…"
            ref={context}
            rows={2}
            value={draft.context}
            variant="composer"
          />
        )}
      </div>
      {fields.message !== undefined && draft.message === null ? (
        <MessageSearchPicker
          disabled={pending || loading}
          onSelect={(message) => edit({ message })}
        />
      ) : null}
      <ItemLinks draft={draft} onDocumentOpen={onDismiss} setDraft={setDraft} />
      <ItemPills
        draft={draft}
        fields={fields}
        loading={loading || pending}
        setDraft={setDraft}
      />
      {failure === null ? null : (
        <DialogFrame.Failure reason={failure.reason} title={failure.title} />
      )}
      <DialogFooter
        disabled={values === null}
        label="Create item"
        onCancel={onDismiss}
        onConfirm={() => submit(false)}
        pending={pending}
        pendingLabel="Creating…"
      >
        <span className="flex items-center gap-2">
          <ItemAttach
            disabled={loading || pending}
            documents={draft.documents}
            messages={fields.message !== undefined}
            onDocument={(id) =>
              setDraft((current) => ({
                ...current,
                documents: [...current.documents, id],
              }))
            }
            onMessage={(message) => edit({ message })}
          />
          <span className="ml-auto flex shrink-0 items-center gap-2 pr-1 text-ink-muted text-label">
            <Switch
              aria-labelledby={moreLabel}
              checked={more}
              data-design="todo-create-more"
              onCheckedChange={setMore}
              size="sm"
            />
            <span id={moreLabel}>Create more</span>
          </span>
        </span>
      </DialogFooter>
    </DialogFrame>
  );
}

export function NewItemDialog({
  list: initial,
  onClose,
  prefill,
}: {
  readonly list: TodoList;
  readonly onClose: () => void;
  readonly prefill?: Partial<ItemDraft>;
}) {
  const [list, setList] = useState(initial);
  const [draft, setDraft] = useState(() =>
    prefill === undefined
      ? itemDrafts.get(initial.fileId)
      : { ...EMPTY_DRAFT, ...prefill }
  );
  const tab = useTasksTab(list.conversation, list.fileId);
  return (
    <TasksContext value={tab.context}>
      <WithMembers members={tab.context.source.members}>
        <NewItemForm
          draft={draft}
          list={list}
          loadFailed={tab.error !== null}
          loading={tab.loading}
          onCreated={() => {
            itemDrafts.drop(list.fileId);
            onClose();
          }}
          onDismiss={() => {
            itemDrafts.keep(list.fileId, draft);
            onClose();
          }}
          onList={(next) => {
            setList(next);
            setDraft((current) => ({ ...current, values: {} }));
          }}
          setDraft={setDraft}
        />
      </WithMembers>
    </TasksContext>
  );
}
