import { Divider } from "@avazal/ui/components/divider/divider";

export function MessageDay({ label }: { readonly label: string }) {
  return (
    <Divider data-day-divider="" variant="quiet">
      <Divider.Label>{label}</Divider.Label>
      <Divider.Rule />
    </Divider>
  );
}
