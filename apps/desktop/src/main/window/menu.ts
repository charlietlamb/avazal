import type { MenuCommand } from "@avazal/schema/desktop/desktop";
import { app, Menu, type MenuItemConstructorOptions, shell } from "electron";

const GROUP_MENUS = [
  ["Navigate", "Go"],
  ["Thread", "Thread"],
  ["Compose", "Compose"],
] as const;

const commandItem =
  (send: (id: string) => void) =>
  (command: MenuCommand): MenuItemConstructorOptions => {
    const typingKey = command.accelerator?.length === 1;
    const hint = command.hint ?? (typingKey ? command.accelerator : undefined);
    return {
      id: command.id,
      label: hint ? `${command.label}    ${hint}` : command.label,
      ...(command.accelerator && !typingKey
        ? { accelerator: command.accelerator, registerAccelerator: false }
        : {}),
      click: () => send(command.id),
    };
  };

export interface MenuExtras {
  readonly appItems?: readonly MenuItemConstructorOptions[];
  readonly menus?: readonly MenuItemConstructorOptions[];
}

export const menuTemplate = (
  commands: readonly MenuCommand[],
  send: (id: string) => void,
  dev: boolean,
  { appItems = [], menus = [] }: MenuExtras = {}
): MenuItemConstructorOptions[] => {
  const item = commandItem(send);
  const inGroup = (group: string) =>
    commands.filter((command) => command.group === group).map(item);
  const settings = commands.find((command) => command.id === "settings.open");
  const view = commands.filter(
    (command) => command.group === "App" && command.id !== "settings.open"
  );
  return [
    {
      label: app.name,
      submenu: [
        { role: "about" },
        ...appItems,
        { type: "separator" },
        ...(settings ? [item(settings)] : []),
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        ...view.map(item),
        ...(dev
          ? ([
              { type: "separator" },
              { role: "reload" },
              { role: "toggleDevTools" },
            ] satisfies MenuItemConstructorOptions[])
          : []),
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomIn", accelerator: "CmdOrCtrl+=", visible: false },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    ...GROUP_MENUS.flatMap(([group, label]) => {
      const submenu = inGroup(group);
      return submenu.length === 0 ? [] : [{ label, submenu }];
    }),
    ...menus,
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        {
          label: "Avazal Help",
          click: () => shell.openExternal("https://avazal.com"),
        },
      ],
    },
  ];
};

export const setAppMenu = (
  commands: readonly MenuCommand[],
  send: (id: string) => void,
  dev: boolean,
  extras: MenuExtras = {}
) =>
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(menuTemplate(commands, send, dev, extras))
  );
