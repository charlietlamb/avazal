import type { PhotoCrop } from "@/components/chat/profile/photo/photo-crop";

const SLIDERS = [
  { key: "zoom", label: "Zoom", min: 1, max: 3 },
  { key: "x", label: "Horizontal", min: 0, max: 1 },
  { key: "y", label: "Vertical", min: 0, max: 1 },
] as const;

export function PhotoCropSliders({
  crop,
  disabled,
  onChange,
}: {
  readonly crop: PhotoCrop;
  readonly disabled: boolean;
  readonly onChange: (key: keyof PhotoCrop, value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {SLIDERS.map(({ key, label, min, max }) => (
        <label
          className="flex items-center gap-3 text-ink-muted text-xs"
          key={key}
        >
          <span className="w-20">{label}</span>
          <input
            className="min-w-0 flex-1 accent-current"
            disabled={disabled}
            max={max}
            min={min}
            onChange={(event) => onChange(key, Number(event.target.value))}
            step={0.01}
            type="range"
            value={crop[key]}
          />
        </label>
      ))}
    </div>
  );
}
