import { ProgressTrack } from "@avazal/ui/components/media/progress-track";

export function SyncBar({ percent }: { readonly percent: number }) {
  return (
    <ProgressTrack
      className="h-0.75 flex-1 overflow-hidden rounded-2xs bg-border"
      fillClassName="rounded-2xs bg-ink transition-transform"
      value={percent / 100}
    />
  );
}
