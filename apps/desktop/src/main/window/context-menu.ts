import {
  type BrowserWindow,
  type ContextMenuParams,
  Menu,
  type MenuItemConstructorOptions,
  shell,
  type WebContents,
} from "electron";

const SEPARATOR: MenuItemConstructorOptions = { type: "separator" };
const MAX_SUGGESTIONS = 5;
const QUOTE_LIMIT = 24;

type MenuParams = Pick<
  ContextMenuParams,
  | "dictionarySuggestions"
  | "editFlags"
  | "isEditable"
  | "misspelledWord"
  | "selectionText"
>;

const quoted = (text: string) =>
  `“${text.length > QUOTE_LIMIT ? `${text.slice(0, QUOTE_LIMIT)}…` : text}”`;

const spellingItems = (
  params: MenuParams,
  contents: WebContents
): MenuItemConstructorOptions[] => {
  if (!params.misspelledWord) {
    return [];
  }
  const suggestions = params.dictionarySuggestions.slice(0, MAX_SUGGESTIONS);
  return [
    ...(suggestions.length === 0
      ? [{ label: "No Guesses Found", enabled: false }]
      : suggestions.map((word) => ({
          label: word,
          click: () => contents.replaceMisspelling(word),
        }))),
    SEPARATOR,
    {
      label: "Add to Dictionary",
      click: () =>
        contents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
    },
    SEPARATOR,
  ];
};

const selectionItems = (
  selection: string,
  contents: WebContents
): MenuItemConstructorOptions[] =>
  selection
    ? [
        ...(process.platform === "darwin"
          ? [
              {
                label: `Look Up ${quoted(selection)}`,
                click: () => contents.showDefinitionForSelection(),
              },
            ]
          : []),
        {
          label: "Search with Google",
          click: () =>
            shell.openExternal(
              `https://www.google.com/search?q=${encodeURIComponent(selection)}`
            ),
        },
        SEPARATOR,
      ]
    : [];

export const contextMenuTemplate = (
  params: MenuParams,
  contents: WebContents
): MenuItemConstructorOptions[] => {
  const selection = params.selectionText.trim();
  if (!(params.isEditable || selection)) {
    return [];
  }
  const { editFlags } = params;
  return [
    ...spellingItems(params, contents),
    ...selectionItems(selection, contents),
    ...(params.isEditable
      ? ([
          { role: "cut", enabled: editFlags.canCut },
          { role: "copy", enabled: editFlags.canCopy },
          { role: "paste", enabled: editFlags.canPaste },
          SEPARATOR,
          { role: "selectAll", enabled: editFlags.canSelectAll },
        ] satisfies MenuItemConstructorOptions[])
      : [{ role: "copy" } satisfies MenuItemConstructorOptions]),
  ];
};

export const attachContextMenu = (window: BrowserWindow) =>
  window.webContents.on("context-menu", (_event, params) => {
    const template = contextMenuTemplate(params, window.webContents);
    if (template.length > 0) {
      Menu.buildFromTemplate(template).popup({ window });
    }
  });
