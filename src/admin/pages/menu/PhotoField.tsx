/* Photo slot: click or drop an image; it stays on this device as a local object URL (the demo has no
   upload backend). Without a photo the guest app shows the designed category fallback. */
import { useId, useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { cn } from "@/lib/cn";
import type { ProductIconKey } from "@/types";
import { Btn } from "./common";

const MAX_BYTES = 5 * 1024 * 1024;

export function PhotoField({ value, name, icon, onChange, label = "Photo" }: { value?: string; name: string; icon: ProductIconKey; onChange: (url: string | undefined) => void; label?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const take = (f: File | undefined | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setErr(`${f.name} isn't an image. Use JPG, PNG or WebP.`);
    if (f.size > MAX_BYTES) return setErr(`${f.name} is ${(f.size / 1024 / 1024).toFixed(1)} MB. The limit is 5 MB.`);
    setErr(null);
    onChange(URL.createObjectURL(f));
  };

  return (
    <div>
      <p id={`${id}-l`} className="mb-1 text-label text-fg">
        {label} <span className="text-fg-2">(optional)</span>
      </p>
      <div className="flex items-start gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files?.[0]);
          }}
          className={cn("relative size-24 shrink-0 rounded-sm", over && "outline-2 outline-offset-2 outline-focus")}
        >
          <ProductImage item={{ name: name || "New item", image: value, icon }} radius="sm" size={96} />
          {!value && (
            <span className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-caption text-fg-2" aria-hidden>
              Fallback
            </span>
          )}
        </div>
        <div className="min-w-0 pt-1">
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" variant="outline" icon={value ? Upload : ImagePlus} onClick={() => input.current?.click()} aria-describedby={`${id}-h${err ? ` ${id}-e` : ""}`}>
              {value ? "Replace photo" : "Upload photo"}
            </Btn>
            {value && (
              <Btn size="sm" variant="text" icon={Trash2} onClick={() => (onChange(undefined), setErr(null))}>
                Remove
              </Btn>
            )}
          </div>
          <p id={`${id}-h`} className="mt-1.5 text-caption text-fg-2">
            Square, at least 800 px, up to 5 MB. Drop a file on the tile or upload. Without one, guests see the designed {icon === "group" ? "combo" : "category"} tile.
          </p>
          {err && (
            <p id={`${id}-e`} role="alert" className="mt-1 text-caption text-danger">
              {err}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-labelledby={`${id}-l`}
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
