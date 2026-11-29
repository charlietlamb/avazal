import { useStore } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { IdentityPictureField } from "@/components/settings/agents/identities/identity-picture-field";
import { IdentityTextField } from "@/components/settings/agents/identities/identity-text-field";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import {
  handleProblem,
  handleTaken,
  nameProblem,
  nameTaken,
} from "@/settings/agents/identity-errors";
import { handleFrom } from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";
import {
  agentIdentitiesQuery,
  fullOrganizationQuery,
} from "@/settings/api/settings-queries";

export function IdentityPersona({
  clearTaken,
  form,
  identityId,
  owner,
  taken,
}: {
  readonly clearTaken: () => void;
  readonly form: IdentityForm;
  readonly identityId: string | undefined;
  readonly owner: string;
  readonly taken: "handle" | "name" | null;
}) {
  const workspace = useWorkspaces().active?.name ?? "your workspace";
  const members = useQuery(fullOrganizationQuery).data?.members ?? [];
  const others = (useQuery(agentIdentitiesQuery).data ?? []).filter(
    ({ id }) => id !== identityId
  );
  const name = useStore(form.store, (state) => state.values.name);
  const handle = useStore(form.store, (state) => state.values.handle);
  const people = members.map(({ user }) => user.name);
  const problemOf = (value: string) =>
    nameProblem({ name: value, others, owner, people, workspace });
  const syncHandle = (value: string) => {
    if (form.getFieldMeta("handle")?.isTouched !== true) {
      form.setFieldValue("handle", handleFrom(value));
    }
  };
  return (
    <IdentityPictureField form={form}>
      <IdentityTextField
        form={form}
        label="Name"
        maxLength={40}
        name="name"
        onValueChange={(value) => {
          clearTaken();
          syncHandle(value);
        }}
        placeholder="Claude"
        serverError={
          taken === "name"
            ? (problemOf(name) ?? nameTaken(name, workspace))
            : undefined
        }
        validate={problemOf}
      />
      <IdentityTextField
        form={form}
        label="Handle"
        maxLength={24}
        name="handle"
        onValueChange={clearTaken}
        placeholder="claude"
        prefix="@"
        serverError={
          taken === "handle" ? handleTaken(handle, workspace) : undefined
        }
        validate={(value) =>
          handleProblem({ handle: value, others, workspace })
        }
      />
    </IdentityPictureField>
  );
}
