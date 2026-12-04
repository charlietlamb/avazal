import "./reference.css";
import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";

const boards = import.meta.glob<{ default: ComponentType }>("../paper/*.tsx");

const slug = new URLSearchParams(location.search).get("board");
const load = boards[`../paper/${slug}.tsx`];
const root = document.getElementById("root");

if (load && root) {
  const { default: Board } = await load();
  await document.fonts.ready;
  createRoot(root).render(<Board />);
}
