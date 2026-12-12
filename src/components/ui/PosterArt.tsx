import type { Movie, PaletteToken, PosterMotif } from "@/types";
import { cn } from "@/lib/cn";

export interface PosterArtProps {
  movie: Movie;
  /** Show language · certificate overline (hide on small thumbs). */
  showMeta?: boolean;
  className?: string;
}

const v = (t: PaletteToken) => `var(--color-${t})`;

function Motif({ motif, fg }: { motif: PosterMotif; fg: string }) {
  switch (motif) {
    case "orbit":
      return (
        <g fill="none" stroke={fg}>
          {[28, 48, 68, 88, 108].map((r, i) => (
            <circle key={r} cx="100" cy="112" r={r} strokeOpacity={0.55 - i * 0.09} strokeWidth="1.2" />
          ))}
          <circle cx="100" cy="112" r="16" fill={fg} fillOpacity="0.9" stroke="none" />
          <circle cx="168" cy="74" r="5" fill={fg} stroke="none" />
          <path d="M-10 206 Q100 160 210 206" strokeOpacity="0.6" strokeWidth="1.5" />
        </g>
      );
    case "waves":
      return (
        <g fill="none" stroke={fg} strokeWidth="2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path
              key={i}
              d={`M-10 ${92 + i * 20} C 30 ${78 + i * 20}, 60 ${106 + i * 20}, 100 ${92 + i * 20} S 170 ${78 + i * 20}, 210 ${92 + i * 20}`}
              strokeOpacity={0.85 - i * 0.12}
            />
          ))}
          <circle cx="146" cy="58" r="18" fill={fg} fillOpacity="0.85" stroke="none" />
        </g>
      );
    case "stripes":
      return (
        <g fill={fg}>
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${-20 + i * 48} 40 q 26 60 0 150 l 18 0 q 26 -90 0 -150 z`} fillOpacity={0.22} />
          ))}
          <circle cx="76" cy="112" r="11" fillOpacity="0.9" />
          <circle cx="124" cy="112" r="11" fillOpacity="0.9" />
        </g>
      );
    case "orbs":
      return (
        <g fill={fg}>
          <circle cx="62" cy="96" r="30" fillOpacity="0.9" />
          <circle cx="128" cy="82" r="22" fillOpacity="0.55" />
          <circle cx="146" cy="140" r="34" fillOpacity="0.3" />
          <circle cx="86" cy="156" r="16" fillOpacity="0.7" />
          <circle cx="40" cy="168" r="9" fillOpacity="0.45" />
        </g>
      );
    case "sunburst":
      return (
        <g stroke={fg} strokeOpacity="0.5" strokeWidth="1.5">
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * Math.PI * 2;
            return <line key={i} x1="100" y1="112" x2={100 + Math.cos(a) * 140} y2={112 + Math.sin(a) * 140} />;
          })}
          <circle cx="100" cy="112" r="24" fill={fg} stroke="none" />
        </g>
      );
  }
}

/**
 * Typographic poster (2:3) built from two palette colours and a motif.
 * No real poster art. Size it with className (e.g. "w-16" or "w-full").
 */
export function PosterArt({ movie, showMeta = true, className }: PosterArtProps) {
  const { bg, fg, motif, titleLines } = movie.poster;
  const longest = Math.max(...titleLines.map((l) => l.length));
  const fontSize = Math.min(40, Math.floor(300 / Math.max(longest, 4)));
  const lineHeight = fontSize * 1.02;
  const startY = 286 - lineHeight * (titleLines.length - 1) - 14;
  return (
    <svg
      viewBox="0 0 200 300"
      role="img"
      aria-label={`${movie.title} poster`}
      className={cn("block aspect-[2/3] h-auto overflow-hidden rounded-xs", className)}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="200" height="300" style={{ fill: v(bg) }} />
      <g style={{ color: v(fg) }}>
        <Motif motif={motif} fg="currentColor" />
        {showMeta && (
          <text
            x="14"
            y="24"
            fill="currentColor"
            fillOpacity="0.8"
            style={{ fontFamily: "var(--font-sans)", fontSize: 10, fontWeight: 650, letterSpacing: "0.12em" }}
          >
            {`${movie.language.toUpperCase()} · ${movie.certificate}`}
          </text>
        )}
        {titleLines.map((line, i) => (
          <text
            key={line}
            x="14"
            y={startY + i * lineHeight}
            fill="currentColor"
            style={{ fontFamily: "var(--font-display)", fontSize, fontWeight: 620, letterSpacing: "-0.01em" }}
          >
            {line}
          </text>
        ))}
      </g>
    </svg>
  );
}
