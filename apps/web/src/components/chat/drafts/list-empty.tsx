import { PaneMessage } from "@/components/layout/pane-message";

export function ListEmpty({
  description,
  title,
}: {
  readonly description: string;
  readonly title: string;
}) {
  return (
    <div className="flex justify-center px-6 pt-16 pb-10">
      <PaneMessage description={description} title={title} />
    </div>
  );
}
