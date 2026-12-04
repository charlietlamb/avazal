import { Button } from "@/components/controls/button";
import { boldPlusGlyph } from "@/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/components/icon/icon";
import { Settings } from "@/features/settings/layout/settings";
import { PasskeyRow } from "@/features/settings/profile/passkey-row";
import { usePasskeys } from "@/features/settings/profile/use-passkeys";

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
