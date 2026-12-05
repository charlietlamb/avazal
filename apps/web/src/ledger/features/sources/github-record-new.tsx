import { Switch } from "@/ledger/components/controls/switch";

export function GitHubRecordNew({
  checked,
  disabled,
  onCheckedChange,
}: {
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2.5 px-2">
      <span className="grow text-ink text-label/4.5" id="github-record-new">
        Record new repositories
      </span>
      <Switch
        aria-labelledby="github-record-new"
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}
