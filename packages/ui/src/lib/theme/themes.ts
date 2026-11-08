import {
  BASE_THEMES,
  CUSTOM_THEMES,
  type ThemeEntry,
  type ThemeMode,
} from "@avazal/ui/lib/theme/theme-list";

const THEMES: readonly ThemeEntry[] = [...BASE_THEMES, ...CUSTOM_THEMES];

export type ThemeChoice =
  | "system"
  | (typeof BASE_THEMES)[number]["id"]
  | (typeof CUSTOM_THEMES)[number]["id"];

const CUSTOM_IDS: readonly string[] = CUSTOM_THEMES.map(({ id }) => id);

export const THEME_IDS = THEMES.map(({ id }) => id);

export const THEME_CLASSES = Object.fromEntries(
  THEMES.map(({ id, mode }) => [id, mode])
);

export const themeById = (id: string | undefined) =>
  THEMES.find((theme) => theme.id === id);

export const customThemeById = (id: string | undefined) =>
  CUSTOM_THEMES.find((theme) => theme.id === id);

export const themeMode = (id: string | undefined): ThemeMode =>
  themeById(id)?.mode ?? "light";

export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("theme");if(${JSON.stringify(CUSTOM_IDS)}.includes(t))document.documentElement.dataset.theme=t}catch(e){}`;

export const paintThemeAttribute = (id: string | undefined) => {
  const root = document.documentElement;
  if (id !== undefined && CUSTOM_IDS.includes(id)) {
    root.dataset.theme = id;
    return;
  }
  delete root.dataset.theme;
};

export const paintTheme = (id: string | undefined) => {
  const root = document.documentElement;
  const mode = themeMode(id);
  paintThemeAttribute(id);
  root.classList.toggle("dark", mode === "dark");
  root.classList.toggle("light", mode === "light");
  root.style.colorScheme = mode;
};
