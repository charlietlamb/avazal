import { SourceRow } from "@/ledger/features/sources/source-row";
import { useSourceItems } from "@/ledger/features/sources/use-source-items";

export function SourcesList() {
  return (
    <div className="flex flex-col">
      {useSourceItems().map((item) => (
        <SourceRow item={item} key={item.id} />
      ))}
    </div>
  );
}
