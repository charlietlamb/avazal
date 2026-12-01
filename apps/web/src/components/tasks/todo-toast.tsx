import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast/toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";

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
