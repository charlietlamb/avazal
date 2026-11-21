import { cn } from "@avazal/ui/lib/utils";

export const STREAM_INSET = "px-4 py-1.5";
export const THREAD_ROOT_INSET = "px-4 py-2";
export const THREAD_REPLY_INSET = "px-4 pt-1.5 pb-0.5";

export interface StreamRun {
  readonly compact: boolean;
  readonly continued: boolean;
  readonly grouped: boolean;
}

export const streamInset = ({ compact, continued, grouped }: StreamRun) => {
  if (compact) {
    return "px-4 py-0.5";
  }
  return cn("px-4", grouped ? "pt-1" : "pt-1.5", continued ? "pb-0" : "pb-1.5");
};

export const replyInset = ({
  continued,
  grouped,
}: Omit<StreamRun, "compact">) =>
  cn("px-4", grouped ? "pt-1" : "pt-1.5", continued ? "pb-0" : "pb-0.5");
