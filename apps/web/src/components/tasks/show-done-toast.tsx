import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";

export const DONE_TOAST_MS = 6000;

export const showDoneToast = ({
  id,
  onUndo,
  title,
}: {
  readonly id: string;
  readonly onUndo: () => void;
  readonly title: string;
}) => {
  const undo = () => {
    panelToasts.dismiss(id);
    onUndo();
  };
  panelToasts.show(
    {
      id,
      render: () => (
        <Toast.Body>
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
          </Toast.Text>
          <Toast.Action onClick={undo}>
            Undo
            <Kbd>Z</Kbd>
          </Toast.Action>
        </Toast.Body>
      ),
      undo: { run: undo, until: Date.now() + DONE_TOAST_MS },
    },
    DONE_TOAST_MS
  );
};
