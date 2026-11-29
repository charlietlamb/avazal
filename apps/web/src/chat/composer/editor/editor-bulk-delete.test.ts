import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { bulkDeleter } from "@/chat/composer/editor/editor-bulk-delete";

const lines = (count: number) =>
  Array.from({ length: count }, (_, index) => `<div>line ${index}</div>`).join(
    ""
  );

const setup = (html: string) => {
  const window = new Window();
  const document = window.document as unknown as Document;
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  const selection = document.getSelection();
  if (selection === null) {
    throw new Error("no selection");
  }
  const input = (inputType: string) =>
    new window.InputEvent("beforeinput", {
      cancelable: true,
      inputType,
    }) as unknown as InputEvent;
  return { input, root, selection };
};

describe("bulk delete", () => {
  test("clears a large draft in one step when everything is selected, and undo brings it back", () => {
    const { input, root, selection } = setup(lines(600));
    const html = root.innerHTML;
    selection.selectAllChildren(root);
    const remove = bulkDeleter();
    const deletion = input("deleteContentBackward");
    expect(remove(root, deletion)).toBe(true);
    expect(deletion.defaultPrevented).toBe(true);
    expect(root.childNodes.length).toBe(0);
    const undo = input("historyUndo");
    expect(remove(root, undo)).toBe(true);
    expect(undo.defaultPrevented).toBe(true);
    expect(root.innerHTML).toBe(html);
  });

  test("leaves small drafts, partial selections and typing to the browser", () => {
    const small = setup(lines(5));
    small.selection.selectAllChildren(small.root);
    expect(
      bulkDeleter()(small.root, small.input("deleteContentBackward"))
    ).toBe(false);
    const partial = setup(lines(600));
    partial.selection.selectAllChildren(partial.root.firstChild as Node);
    expect(
      bulkDeleter()(partial.root, partial.input("deleteContentBackward"))
    ).toBe(false);
    const typing = setup(lines(600));
    typing.selection.selectAllChildren(typing.root);
    expect(bulkDeleter()(typing.root, typing.input("insertText"))).toBe(false);
  });

  test("undo after new typing stays native", () => {
    const { input, root, selection } = setup(lines(600));
    selection.selectAllChildren(root);
    const remove = bulkDeleter();
    remove(root, input("deleteContentBackward"));
    root.textContent = "new words";
    expect(remove(root, input("insertText"))).toBe(false);
    expect(remove(root, input("historyUndo"))).toBe(false);
    expect(root.textContent).toBe("new words");
  });
});
