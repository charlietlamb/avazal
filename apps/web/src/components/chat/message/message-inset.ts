import { cn } from "@avazal/ui/lib/utils";

export const STREAM_INSET = "px-6 py-1.5";
export const THREAD_ROOT_INSET = "px-5 pt-3 pb-2.5";
export const THREAD_REPLY_INSET = "px-5 pt-2 pb-0.5";

export interface StreamRun {
  readonly compact: boolean;
  readonly continued: boolean;
  readonly grouped: boolean;
}

export const streamInset = ({ compact, continued, grouped }: StreamRun) => {
  if (compact) {
    return "px-6 py-0.5";
  }
  return cn(
    "px-6",
    grouped ? "pt-0.5" : "pt-1.5",
    continued ? "pb-0.5" : "pb-1.5"
  );
};
