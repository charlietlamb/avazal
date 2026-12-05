import { CopyBox } from "@/ledger/features/settings/api-keys/copy-box";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function EndpointRow({
  label,
  url,
}: {
  readonly label: string;
  readonly url: string;
}) {
  return (
    <Settings.Row label={label}>
      <CopyBox label={label} value={url} />
    </Settings.Row>
  );
}
