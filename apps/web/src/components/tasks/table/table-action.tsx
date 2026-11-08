import { Button } from "@avazal/ui/components/buttons/button";

export function TableAction({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <Button onClick={onClick} size="mail" variant="line">
      {label}
    </Button>
  );
}
