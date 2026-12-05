import { useSuspenseQuery } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import { Button } from "@/ledger/components/controls/button";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { useUpdateName } from "@/ledger/features/settings/profile/use-update-name";
import {
  autosaveText,
  QUIETLY,
} from "@/ledger/features/settings/save/autosave-listeners";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import { authSessionOptions } from "@/ledger/queries/auth-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function DetailsSection() {
  const { data } = useSuspenseQuery(authSessionOptions(useAccount()));
  const { data: viewer } = useSuspenseQuery(sessionOptions());
  const updateName = useUpdateName((name) =>
    form.setFieldValue("name", name, QUIETLY)
  );
  const form = useLedgerForm({ defaultValues: { name: data.user.name } });

  return (
    <form className="contents" onSubmit={(event) => event.preventDefault()}>
      <Settings.Section title="Details">
        <Settings.Row label="Photo">
          <PersonAvatar person={viewer.person} size={28} />
          <Button variant="outline">Replace</Button>
        </Settings.Row>
        <Settings.Row label="Name">
          <form.AppField
            listeners={autosaveText(data.user.name, updateName.mutate)}
            name="name"
          >
            {(field) => <field.TextField aria-label="Name" />}
          </form.AppField>
        </Settings.Row>
        <Settings.Row label="Email">
          <span className="text-ink-secondary text-label/4.5">
            {data.user.email}
          </span>
        </Settings.Row>
      </Settings.Section>
    </form>
  );
}
