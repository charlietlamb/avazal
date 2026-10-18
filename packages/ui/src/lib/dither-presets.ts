import type { DitheringProps } from "@paper-design/shaders-react";

type DitheringShape = NonNullable<DitheringProps["shape"]>;
type DitheringType = NonNullable<DitheringProps["type"]>;

export interface DitherClumps {
  readonly cut?: number;
  readonly edge?: number;
  readonly frequency: number;
  readonly octaves?: number;
  readonly seed: number;
}

export interface DitherLayer {
  readonly clumps?: DitherClumps;
  readonly mask: string;
  readonly opacity?: number;
  readonly rotation?: number;
  readonly scale: number;
  readonly shape: DitheringShape;
  readonly size?: number;
  readonly speed: number;
  readonly type?: DitheringType;
}

export interface DitherPreset {
  readonly id: string;
  readonly layers: readonly DitherLayer[];
  readonly name: string;
  readonly opacity: number;
}

type LayerOptions = Partial<Omit<DitherLayer, "mask">>;

const beam = (angle: number, from: number, to: number) =>
  `linear-gradient(${angle}deg, black ${from}%, transparent ${to}%)`;

const layer = (mask: string, options: LayerOptions = {}): DitherLayer => ({
  mask,
  scale: 0.7,
  shape: "warp",
  speed: 0.12,
  ...options,
});

const preset = (
  id: string,
  name: string,
  opacity: number,
  layers: readonly DitherLayer[]
): DitherPreset => ({ id, layers, name, opacity });

export const CURRENT_DITHER = preset("current", "Current", 0.13, [
  layer(beam(135, 0, 95), {
    clumps: { cut: 0.5, frequency: 0.004, seed: 5 },
    scale: 0.5,
    size: 4,
  }),
]);

export const LANDING_DITHER = preset("landing", "Crisp 4x4", 0.14, [
  layer(beam(135, 0, 95), {
    clumps: { cut: 0.5, edge: 14, frequency: 0.0045, seed: 5 },
    scale: 0.5,
    size: 2.5,
    type: "4x4",
  }),
]);
