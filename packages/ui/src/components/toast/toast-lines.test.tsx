import { describe, expect, spyOn, test } from "bun:test";
import { Toast } from "@avazal/ui/components/toast/toast";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { renderToStaticMarkup } from "react-dom/server";

const handWritten = (title: string, detail: string) =>
  renderToStaticMarkup(
    <Toast.Text>
      <Toast.Title>{title}</Toast.Title>
      {detail === "" ? null : <Toast.Detail>{detail}</Toast.Detail>}
    </Toast.Text>
  );

describe("Toast.Lines", () => {
  test("renders the hand-written title and detail markup", () => {
    for (const detail of ["", "In #design"]) {
      expect(
        renderToStaticMarkup(
          <Toast.Lines detail={detail} title="Link copied" />
        )
      ).toBe(handWritten("Link copied", detail));
    }
  });
});

describe("dismissThen", () => {
  test("dismisses the toast before running the action", () => {
    const steps: string[] = [];
    const dismiss = spyOn(panelToasts, "dismiss").mockImplementation((id) => {
      steps.push(`dismiss ${id}`);
    });
    dismissThen("t1", () => steps.push("run"))();
    expect(steps).toEqual(["dismiss t1", "run"]);
    dismiss.mockRestore();
  });
});
