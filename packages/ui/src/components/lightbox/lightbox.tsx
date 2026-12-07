import { LightboxAction } from "@avazal/ui/components/lightbox/lightbox-action";
import { LightboxClose } from "@avazal/ui/components/lightbox/lightbox-close";
import { LightboxCount } from "@avazal/ui/components/lightbox/lightbox-count";
import { LightboxHeader } from "@avazal/ui/components/lightbox/lightbox-header";
import { LightboxImage } from "@avazal/ui/components/lightbox/lightbox-image";
import { LightboxRoot } from "@avazal/ui/components/lightbox/lightbox-root";
import { LightboxStage } from "@avazal/ui/components/lightbox/lightbox-stage";
import { LightboxStep } from "@avazal/ui/components/lightbox/lightbox-step";
import { LightboxTitle } from "@avazal/ui/components/lightbox/lightbox-title";

export const Lightbox = Object.assign(LightboxRoot, {
  Action: LightboxAction,
  Close: LightboxClose,
  Count: LightboxCount,
  Header: LightboxHeader,
  Image: LightboxImage,
  Stage: LightboxStage,
  Step: LightboxStep,
  Title: LightboxTitle,
});
