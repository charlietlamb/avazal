import { Pill } from "@avazal/ui/components/pill/pill";
import { cn } from "@avazal/ui/lib/utils";
import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { type SyntheticEvent, useState } from "react";
import { linkIconUrl } from "@/chat/media/links/link-media";
import { type IconTone, iconTone, needsBacking } from "@/chat/status/icon-tone";
import { useAppliedScheme } from "@/lib/desktop/use-applied-scheme";

const SAMPLE = 16;
const TONES = new Map<string, IconTone>();

const measure = (image: HTMLImageElement): IconTone => {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return "mixed";
  }
  try {
    context.drawImage(image, 0, 0, SAMPLE, SAMPLE);
    return iconTone(context.getImageData(0, 0, SAMPLE, SAMPLE).data);
  } catch {
    return "mixed";
  }
};

export function LinkFavicon({ url }: { readonly url: string }) {
  const scheme = useAppliedScheme();
  const src = linkIconUrl(url, scheme);
  const [failed, setFailed] = useState<string | null>(null);
  const [measured, setMeasured] = useState<{
    readonly src: string;
    readonly tone: IconTone;
  } | null>(null);
  if (src === null || failed === src) {
    return <Pill.Icon render={<GlobeSimpleIcon weight="bold" />} />;
  }
  const tone = TONES.get(src) ?? (measured?.src === src ? measured.tone : null);
  const backed = tone !== null && needsBacking(tone, scheme);
  const image = {
    onError: () => setFailed(src),
    onLoad: (event: SyntheticEvent<HTMLImageElement>) => {
      const next = TONES.get(src) ?? measure(event.currentTarget);
      TONES.set(src, next);
      setMeasured({ src, tone: next });
    },
    src,
  };
  return (
    <span
      className={cn(
        "inline-flex size-3.5 shrink-0 items-center justify-center overflow-hidden rounded-xs",
        backed && "bg-ink p-px"
      )}
    >
      <img
        alt=""
        className="size-full object-contain"
        height={14}
        width={14}
        {...image}
      />
    </span>
  );
}
