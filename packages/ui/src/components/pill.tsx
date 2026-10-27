import { PillDetail } from "@avazal/ui/components/pill/pill-detail";
import { PillIcon } from "@avazal/ui/components/pill/pill-icon";
import { PillLabel } from "@avazal/ui/components/pill/pill-label";
import { PillRoot } from "@avazal/ui/components/pill/pill-root";

export const Pill = Object.assign(PillRoot, {
  Detail: PillDetail,
  Icon: PillIcon,
  Label: PillLabel,
});
