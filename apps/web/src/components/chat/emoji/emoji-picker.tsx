import { type ComponentProps, lazy, Suspense } from "react";

export const PICKER_SURFACE = "overflow-hidden p-0";

const Panel = lazy(() =>
  import("@/components/chat/emoji/emoji-picker-panel").then((module) => ({
    default: module.EmojiPickerPanel,
  }))
);

export function EmojiPicker(props: ComponentProps<typeof Panel>) {
  return (
    <Suspense fallback={<div className="h-[468px] w-[361px] max-w-full" />}>
      <Panel {...props} />
    </Suspense>
  );
}
