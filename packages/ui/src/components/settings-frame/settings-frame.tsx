import { SettingsFrameActions } from "@avazal/ui/components/settings-frame/settings-frame-actions";
import { SettingsFrameCard } from "@avazal/ui/components/settings-frame/settings-frame-card";
import { SettingsFrameDescription } from "@avazal/ui/components/settings-frame/settings-frame-description";
import { SettingsFrameHeader } from "@avazal/ui/components/settings-frame/settings-frame-header";
import { SettingsFrameHeading } from "@avazal/ui/components/settings-frame/settings-frame-heading";
import { SettingsFrameNavBody } from "@avazal/ui/components/settings-frame/settings-frame-nav-body";
import { SettingsFrameNavGroup } from "@avazal/ui/components/settings-frame/settings-frame-nav-group";
import { SettingsFrameNavHeader } from "@avazal/ui/components/settings-frame/settings-frame-nav-header";
import { SettingsFrameRoot } from "@avazal/ui/components/settings-frame/settings-frame-root";
import { SettingsFrameSection } from "@avazal/ui/components/settings-frame/settings-frame-section";
import { SettingsFrameTitle } from "@avazal/ui/components/settings-frame/settings-frame-title";
import { SettingsFrameWide } from "@avazal/ui/components/settings-frame/settings-frame-wide";

export const SettingsFrame = Object.assign(SettingsFrameRoot, {
  Actions: SettingsFrameActions,
  Card: SettingsFrameCard,
  Description: SettingsFrameDescription,
  Header: SettingsFrameHeader,
  Heading: SettingsFrameHeading,
  NavBody: SettingsFrameNavBody,
  NavGroup: SettingsFrameNavGroup,
  NavHeader: SettingsFrameNavHeader,
  Section: SettingsFrameSection,
  Title: SettingsFrameTitle,
  Wide: SettingsFrameWide,
});
