import { describe, expect, test } from "bun:test";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { renderToStaticMarkup } from "react-dom/server";

const TRIGGER = /<button[^>]*>/;

const OPTIONS = [{ label: "Member", value: "member" }];

function RoleForm({ error }: { readonly error?: string }) {
  const form = useAppForm({ defaultValues: { role: "" } });
  return (
    <form.AppField
      defaultMeta={
        error === undefined
          ? undefined
          : { isTouched: true, errorMap: { onChange: error }, errors: [error] }
      }
      name="role"
    >
      {(field) => <field.SelectField label="Role" options={OPTIONS} />}
    </form.AppField>
  );
}

const trigger = (markup: string) => markup.match(TRIGGER)?.[0] ?? "";

describe("SelectField", () => {
  test("points the trigger at the shown error", () => {
    const markup = renderToStaticMarkup(<RoleForm error="Pick a role" />);
    expect(trigger(markup)).toContain('aria-invalid="true"');
    expect(trigger(markup)).toContain('aria-describedby="role-error"');
    expect(markup).toContain('id="role-error"');
  });

  test("stays valid without an error", () => {
    const markup = renderToStaticMarkup(<RoleForm />);
    expect(trigger(markup)).toContain('aria-invalid="false"');
    expect(trigger(markup)).not.toContain("aria-describedby");
  });
});
