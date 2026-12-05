import { Select as BaseSelect } from "@base-ui/react/select";
import { SelectItem } from "@/ledger/components/controls/select-item";
import { SelectPopup } from "@/ledger/components/controls/select-popup";
import { SelectTrigger } from "@/ledger/components/controls/select-trigger";

function SelectRoot<Value, Multiple extends boolean | undefined = false>(
  props: BaseSelect.Root.Props<Value, Multiple>
) {
  return <BaseSelect.Root {...props} />;
}

export const Select = Object.assign(SelectRoot, {
  Item: SelectItem,
  Popup: SelectPopup,
  Trigger: SelectTrigger,
});
