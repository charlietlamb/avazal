import { type ComponentProps, lazy, Suspense } from "react";

export const PICKER_SURFACE = "overflow-hidden p-0";

const loadPanel = () =>
  import("@/components/chat/emoji/emoji-picker-panel").then((module) => ({
    default: module.EmojiPickerPanel,
  }));

const Panel = lazy(loadPanel);

const preload = () => {
  loadPanel().catch(() => undefined);
};

export const pickerIntent = { onFocus: preload, onPointerEnter: preload };

export function EmojiPicker(props: ComponentProps<typeof Panel>) {
  return (
    <Suspense fallback={<div className="h-[468px] w-[361px] max-w-full" />}>
      <Panel {...props} />
    </Suspense>
  );
}
