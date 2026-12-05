import { Button } from "@/ledger/components/controls/button";
import { boldPlusGlyph } from "@/ledger/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { PasskeyRow } from "@/ledger/features/settings/profile/passkey-row";
import { usePasskeys } from "@/ledger/features/settings/profile/use-passkeys";

export function PasskeysSection() {
  const passkeys = usePasskeys();

  return (
    <Settings.Section
      aside={
        <Button
          disabled={passkeys.adding}
          onClick={passkeys.add}
          variant="outline"
        >
          <Icon className="text-icon" glyph={boldPlusGlyph} size={12} />
          Add passkey
        </Button>
      }
      title="Passkeys"
    >
      {passkeys.items.map((passkey) => (
        <PasskeyRow
          key={passkey.id}
          onRemove={passkeys.remove}
          passkey={passkey}
        />
      ))}
    </Settings.Section>
  );
}
