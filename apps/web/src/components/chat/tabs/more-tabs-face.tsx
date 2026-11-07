import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { CaretDownIcon } from "@phosphor-icons/react";

export function MoreTabsFace() {
  return (
    <>
      <Tabs.Label>More</Tabs.Label>
      <CaretDownIcon aria-hidden="true" className="size-2.5" />
    </>
  );
}
