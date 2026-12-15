import { TextField } from "@avazal/ui/components/form/text-field";

export function InviteEmailField() {
  return (
    <TextField
      autoComplete="off"
      label="Email"
      placeholder="name@company.com"
      size="default"
      type="email"
    />
  );
}
