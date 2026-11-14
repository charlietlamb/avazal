export type ThemeMode = "dark" | "light";

interface ThemeSwatch {
  readonly accent: string;
  readonly ground: string;
}

export interface ThemeEntry {
  readonly credit?: string;
  readonly id: string;
  readonly label: string;
  readonly mode: ThemeMode;
  readonly swatch: ThemeSwatch;
}

export const BASE_THEMES = [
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
    swatch: { accent: "#1200ff", ground: "#000000" },
  },
] as const satisfies readonly ThemeEntry[];

export const CUSTOM_THEMES = [
  {
    credit: "Slack-style aubergine, original colours.",
    id: "aubergine",
    label: "Aubergine",
    mode: "dark",
    swatch: { accent: "#147a66", ground: "#351038" },
  },
  {
    credit: "Based on Dracula, MIT licence.",
    id: "dracula",
    label: "Dracula",
    mode: "dark",
    swatch: { accent: "#bd93f9", ground: "#21222c" },
  },
  {
    credit: "Based on GitHub Dark, MIT licence.",
    id: "github-dark",
    label: "GitHub Dark",
    mode: "dark",
    swatch: { accent: "#238636", ground: "#010409" },
  },
  {
    credit: "Based on Gruvbox, MIT licence.",
    id: "gruvbox-dark",
    label: "Gruvbox Dark",
    mode: "dark",
    swatch: { accent: "#fabd2f", ground: "#1d2021" },
  },
  {
    credit: "Based on Kanagawa, MIT licence.",
    id: "kanagawa",
    label: "Kanagawa",
    mode: "dark",
    swatch: { accent: "#7e9cd8", ground: "#16161d" },
  },
  {
    credit: "Original Avazal dark.",
    id: "midnight",
    label: "Midnight",
    mode: "dark",
    swatch: { accent: "#1200ff", ground: "#0a0a0b" },
  },
  {
    credit: "Based on Monokai in VS Code, MIT licence.",
    id: "monokai",
    label: "Monokai",
    mode: "dark",
    swatch: { accent: "#a6e22e", ground: "#1e1f1c" },
  },
  {
    credit: "Based on Night Owl, MIT licence.",
    id: "night-owl",
    label: "Night Owl",
    mode: "dark",
    swatch: { accent: "#82aaff", ground: "#00101e" },
  },
  {
    credit: "Based on Nord, MIT licence.",
    id: "nord",
    label: "Nord",
    mode: "dark",
    swatch: { accent: "#88c0d0", ground: "#242933" },
  },
  {
    credit: "Based on Rosé Pine, MIT licence.",
    id: "rose-pine",
    label: "Rosé Pine",
    mode: "dark",
    swatch: { accent: "#c4a7e7", ground: "#191724" },
  },
  {
    credit: "Based on Tokyo Night, MIT licence.",
    id: "tokyo-night",
    label: "Tokyo Night",
    mode: "dark",
    swatch: { accent: "#7aa2f7", ground: "#16161e" },
  },
  {
    credit: "Original colours, built on Avazal blue.",
    id: "ultramarine-flood",
    label: "Ultramarine Flood",
    mode: "dark",
    swatch: { accent: "#ffffff", ground: "#1200ff" },
  },
  {
    credit: "Based on Ayu, MIT licence.",
    id: "ayu-light",
    label: "Ayu Light",
    mode: "light",
    swatch: { accent: "#ffaa33", ground: "#f3f4f5" },
  },
  {
    credit: "Based on Catppuccin Latte, MIT licence.",
    id: "catppuccin-latte",
    label: "Catppuccin Latte",
    mode: "light",
    swatch: { accent: "#8839ef", ground: "#e6e9ef" },
  },
  {
    credit: "Based on Everforest, MIT licence.",
    id: "everforest-light",
    label: "Everforest Light",
    mode: "light",
    swatch: { accent: "#687601", ground: "#f4f0d9" },
  },
  {
    credit: "Based on GitHub Light, MIT licence.",
    id: "github-light",
    label: "GitHub Light",
    mode: "light",
    swatch: { accent: "#1e843b", ground: "#f6f8fa" },
  },
  {
    credit: "Based on Rosé Pine Dawn, MIT licence.",
    id: "rose-pine-dawn",
    label: "Rosé Pine Dawn",
    mode: "light",
    swatch: { accent: "#286983", ground: "#f2e9e1" },
  },
  {
    credit: "Based on Solarized, MIT licence.",
    id: "solarized-light",
    label: "Solarized Light",
    mode: "light",
    swatch: { accent: "#2073af", ground: "#eee8d5" },
  },
  {
    credit: "Original colours, built on Avazal blue.",
    id: "ultramarine",
    label: "Ultramarine",
    mode: "light",
    swatch: { accent: "#1200ff", ground: "#e4e9ff" },
  },
] as const satisfies readonly ThemeEntry[];
