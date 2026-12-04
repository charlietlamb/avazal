import { Select as BaseSelect } from "@base-ui/react/select";
import { SelectItem } from "@/components/controls/select-item";
import { SelectPopup } from "@/components/controls/select-popup";
import { SelectTrigger } from "@/components/controls/select-trigger";

export const Select = Object.assign(BaseSelect.Root, {
  Item: SelectItem,
  Popup: SelectPopup,
  Trigger: SelectTrigger,
});
