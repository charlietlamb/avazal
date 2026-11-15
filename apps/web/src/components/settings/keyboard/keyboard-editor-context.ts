import { createContext, use } from "react";
import type { useKeyboardEditor } from "@/keyboard/use-keyboard-editor";

type KeyboardEditor = ReturnType<typeof useKeyboardEditor>;

export const KeyboardEditorContext = createContext<KeyboardEditor | null>(null);

export function useEditor() {
  const editor = use(KeyboardEditorContext);
  if (editor === null) {
    throw new Error("useEditor needs a KeyboardEditorContext");
  }
  return editor;
}
