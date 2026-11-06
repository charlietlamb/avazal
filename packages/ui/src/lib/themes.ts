export type ThemeMode = "dark" | "light";

interface ThemeSwatch {
  readonly accent: string;
  readonly ground: string;
}

interface ThemeEntry {
  readonly credit?: string;
  readonly id: string;
  readonly label: string;
  readonly mode: ThemeMode;
  readonly swatch: ThemeSwatch;
}

const BASE_THEMES = [
  {
    id: "light",
    label: "Light",
    mode: "light",
    swatch: { accent: "#1200ff", ground: "#f8fafc" },
  },
  {
    id: "dark",
    label: "Dark",
    mode: "dark",
    swatch: { accent: "#1200ff", ground: "#0a0a0b" },
  },
] as const satisfies readonly ThemeEntry[];

export const CUSTOM_THEMES = [
  {
    credit: "Based on Dracula, MIT licence.",
    id: "dracula",
    label: "Dracula",
    mode: "dark",
    swatch: { accent: "#bd93f9", ground: "#21222c" },
  },
  {
    credit: "Based on Nord, MIT licence.",
    id: "nord",
    label: "Nord",
    mode: "dark",
    swatch: { accent: "#88c0d0", ground: "#242933" },
  },
  {
    credit: "Based on Tokyo Night, MIT licence.",
    id: "tokyo-night",
    label: "Tokyo Night",
    mode: "dark",
    swatch: { accent: "#7aa2f7", ground: "#16161e" },
  },
  {
    credit: "Slack-style aubergine, original colours.",
    id: "aubergine",
    label: "Aubergine",
    mode: "dark",
    swatch: { accent: "#147a66", ground: "#351038" },
  },
  {
    credit: "Based on Solarized, MIT licence.",
    id: "solarized-light",
    label: "Solarized Light",
    mode: "light",
    swatch: { accent: "#2073af", ground: "#eee8d5" },
  },
  {
    credit: "Based on Catppuccin Latte, MIT licence.",
    id: "catppuccin-latte",
    label: "Catppuccin Latte",
    mode: "light",
    swatch: { accent: "#8839ef", ground: "#e6e9ef" },
  },
] as const satisfies readonly ThemeEntry[];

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
