import { describe, expect, mock, test } from "bun:test";
import type { WebContents } from "electron";
import { contextMenuTemplate } from "./context-menu";

const EDIT_FLAGS = {
  canUndo: true,
  canRedo: true,
  canCut: true,
  canCopy: true,
  canPaste: true,
  canDelete: true,
  canSelectAll: true,
  canEditRichly: true,
};

const params = (
  overrides: Partial<Parameters<typeof contextMenuTemplate>[0]>
) => ({
  dictionarySuggestions: [],
  editFlags: EDIT_FLAGS,
  isEditable: true,
  misspelledWord: "",
  selectionText: "",
  ...overrides,
});

const fakeContents = () => {
  const replaceMisspelling = mock(() => undefined);
  const addWord = mock(() => true);
  const contents = {
    replaceMisspelling,
    session: { addWordToSpellCheckerDictionary: addWord },
  } as unknown as WebContents;
  return { contents, replaceMisspelling, addWord };
};

const labels = (template: ReturnType<typeof contextMenuTemplate>) =>
  template.map((item) => item.label ?? item.role ?? item.type);

describe("context menu", () => {
  test("offers spelling suggestions that replace the misspelled word", () => {
    const { contents, replaceMisspelling, addWord } = fakeContents();
    const template = contextMenuTemplate(
      params({
        misspelledWord: "convieiennt",
        dictionarySuggestions: ["convenient", "convenience"],
      }),
      contents
    );
    expect(labels(template).slice(0, 4)).toEqual([
      "convenient",
      "convenience",
      "separator",
      "Add to Dictionary",
    ]);
    template[0]?.click?.({} as never, undefined, {} as never);
    expect(replaceMisspelling).toHaveBeenCalledWith("convenient");
    template[3]?.click?.({} as never, undefined, {} as never);
    expect(addWord).toHaveBeenCalledWith("convieiennt");
  });

  test("says when there are no guesses", () => {
    const template = contextMenuTemplate(
      params({ misspelledWord: "qzxv" }),
      fakeContents().contents
    );
    expect(template[0]).toMatchObject({
      label: "No Guesses Found",
      enabled: false,
    });
  });

  test("shows edit actions in a field without a misspelling", () => {
    expect(
      labels(contextMenuTemplate(params({}), fakeContents().contents))
    ).toEqual(["cut", "copy", "paste", "separator", "selectAll"]);
  });

  test("shows search and copy for selected text outside a field", () => {
    const template = contextMenuTemplate(
      params({ isEditable: false, selectionText: " hello " }),
      fakeContents().contents
    );
    expect(labels(template)).toContain("Search with Google");
    expect(labels(template).at(-1)).toBe("copy");
  });

  test("stays out of the way elsewhere", () => {
    expect(
      contextMenuTemplate(
        params({ isEditable: false }),
        fakeContents().contents
      )
    ).toEqual([]);
  });
});
