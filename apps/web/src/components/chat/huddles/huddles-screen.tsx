import { HeaderBar } from "@avazal/ui/components/header-bar";
import { HeadphonesIcon } from "@phosphor-icons/react";
import { HeaderActions } from "@/components/chat/header-actions";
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
        <HeaderActions label="Huddles options" more={false} />
      </HomeHeader>
      <HuddlesBody />
    </HomeScreen>
  );
}
