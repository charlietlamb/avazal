import { Kbd } from "@avazal/ui/components/kbd";
import { ProgressTrack } from "@avazal/ui/components/media/progress-track";
import { Toast } from "@avazal/ui/components/toast/toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { CircleNotchIcon } from "@phosphor-icons/react";

export const TODO_TOAST_MS = 6000;

interface TodoToastAction {
  readonly key?: string;
  readonly label: string;
  readonly run: () => void;
}

const undoAction = (run: () => void): TodoToastAction => ({
  key: "Z",
  label: "Undo",
  run,
});

export const showTodoProgress = ({
  done,
  id,
  title,
  total,
}: {
  readonly done: number;
  readonly id: string;
  readonly title: string;
  readonly total: number;
}) =>
  panelToasts.show(
    {
      id,
      render: () => (
        <Toast.Body data-design="todo-progress">
          <Toast.Icon
            className="animate-spin motion-reduce:animate-none"
            render={<CircleNotchIcon />}
            tone="muted"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="flex min-w-0 items-center gap-3">
              <Toast.Title>{title}</Toast.Title>
              <Toast.Detail className="ml-auto shrink-0 tabular-nums">
                {done} of {total}
              </Toast.Detail>
            </span>
            <ProgressTrack
              className="h-0.75 overflow-hidden rounded-full bg-alpha-8"
              fillClassName="rounded-full bg-ink"
              value={total === 0 ? 0 : done / total}
            />
          </span>
        </Toast.Body>
      ),
      undo: null,
    },
    Number.POSITIVE_INFINITY
  );

export const showTodoToast = ({
  action: given,
  duration = TODO_TOAST_MS,
  id,
  onUndo,
  title,
}: {
  readonly action?: TodoToastAction;
  readonly duration?: number;
  readonly id: string;
  readonly onUndo?: () => void;
  readonly title: string;
}) => {
  const action = onUndo === undefined ? given : undoAction(onUndo);
  const run = () => {
    panelToasts.dismiss(id);
    action?.run();
  };
  panelToasts.show(
    {
      id,
      render: () => (
        <Toast.Body data-design="todo-toast">
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
          </Toast.Text>
          {action === undefined ? null : (
            <Toast.Action onClick={run}>
              {action.label}
              {action.key === undefined ? null : <Kbd>{action.key}</Kbd>}
            </Toast.Action>
          )}
        </Toast.Body>
      ),
      undo: onUndo === undefined ? null : { run, until: Date.now() + duration },
    },
    duration
  );
};
