import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { HeadphonesIcon } from "@phosphor-icons/react";
import { HeaderBell } from "@/components/chat/headers/header-bell";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HuddlesBody } from "@/components/chat/huddles/huddles-body";

export function HuddlesScreen() {
  return (
    <HomeScreen>
      <HomeHeader icon={HeadphonesIcon} title="Huddles">
        <HeaderBar.Note>
          Live and recent huddles in your channels and DMs
        </HeaderBar.Note>
        <HeaderBell
          className={iconButtonVariants({ size: "xs", variant: "faint" })}
          muted={false}
        />
      </HomeHeader>
      <HuddlesBody />
    </HomeScreen>
  );
}
