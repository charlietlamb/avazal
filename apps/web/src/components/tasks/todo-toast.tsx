import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast/toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";

export const TODO_TOAST_MS = 6000;

interface TodoToastAction {
  readonly key?: string;
  readonly label: string;
  readonly run: () => void;
}

export const showTodoToast = ({
  action,
  duration = TODO_TOAST_MS,
  id,
  title,
  undo = false,
}: {
  readonly action?: TodoToastAction;
  readonly duration?: number;
  readonly id: string;
  readonly title: string;
  readonly undo?: boolean;
}) => {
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
      undo:
        undo && action !== undefined
          ? { run, until: Date.now() + duration }
          : null,
    },
    duration
  );
};
