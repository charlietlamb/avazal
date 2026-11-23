import { type ComponentProps, lazy, Suspense } from "react";
import type { EmojiPickerPanel } from "@/components/chat/emoji/emoji-picker-panel";
import { whenIdle } from "@/lib/when-idle";

export const PICKER_SURFACE = "overflow-hidden p-0";

let LoadedPanel: typeof EmojiPickerPanel | null = null;

const loadPanel = () =>
  import("@/components/chat/emoji/emoji-picker-panel").then((module) => {
    LoadedPanel = module.EmojiPickerPanel;
    return { default: module.EmojiPickerPanel };
  });

const Panel = lazy(loadPanel);

const preload = () => {
  loadPanel().catch(() => undefined);
};

export const pickerIntent = { onFocus: preload, onPointerEnter: preload };

export const preloadPickerWhenIdle = () => whenIdle(preload);

export function EmojiPicker(props: ComponentProps<typeof EmojiPickerPanel>) {
  if (LoadedPanel !== null) {
    return <LoadedPanel {...props} />;
  }
  return (
    <Suspense fallback={<div className="h-[468px] w-[361px] max-w-full" />}>
      <Panel {...props} />
    </Suspense>
  );
}
