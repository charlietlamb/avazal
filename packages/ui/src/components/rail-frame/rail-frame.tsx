import { RailFrameAddButton } from "@avazal/ui/components/rail-frame/rail-frame-add-button";
import { RailFrameButton } from "@avazal/ui/components/rail-frame/rail-frame-button";
import { RailFrameCount } from "@avazal/ui/components/rail-frame/rail-frame-count";
import { RailFrameDot } from "@avazal/ui/components/rail-frame/rail-frame-dot";
import { RailFrameFoot } from "@avazal/ui/components/rail-frame/rail-frame-foot";
import { RailFrameHead } from "@avazal/ui/components/rail-frame/rail-frame-head";
import { RailFrameRoot } from "@avazal/ui/components/rail-frame/rail-frame-root";
import { RailFrameTile } from "@avazal/ui/components/rail-frame/rail-frame-tile";
import { RailFrameTiles } from "@avazal/ui/components/rail-frame/rail-frame-tiles";
import { RailFrameTooltip } from "@avazal/ui/components/rail-frame/rail-frame-tooltip";

export const RailFrame = Object.assign(RailFrameRoot, {
  AddButton: RailFrameAddButton,
  Button: RailFrameButton,
  Count: RailFrameCount,
  Dot: RailFrameDot,
  Foot: RailFrameFoot,
  Head: RailFrameHead,
  Tile: RailFrameTile,
  Tiles: RailFrameTiles,
  Tooltip: RailFrameTooltip,
});
