"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { Status } from "@/lib/labels";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function GlassCard({
  children,
  className,
  hi,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { hi?: boolean }) {
  return (
    <div className={cx(hi ? "glass-hi" : "glass", "rounded-[26px]", className)} {...rest}>
      {children}
    </div>
  );
}

export function usd(n: number) {
  if (!Number.isFinite(n)) return "$0.00";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function usdShort(n: number) {
  if (n === 0) return "$0";
  if (n < 0.01) return "<$0.01";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n >= 1000 ? 0 : 2 });
}

export function sol(lamports: number, digits = 4) {
  return (lamports / 1e9).toFixed(digits);
}

/** Dot-matrix amount, with the cents dimmed ("$8,450.75"). */
export function DotAmount({
  value,
  prefix = "",
  className,
  dimCents = true,
  text,
}: {
  value?: number;
  prefix?: string;
  className?: string;
  dimCents?: boolean;
  text?: string;
}) {
  const s = text ?? usd(value ?? 0);
  const i = s.lastIndexOf(".");
  const [whole, cents] = i >= 0 && dimCents ? [s.slice(0, i), s.slice(i)] : [s, ""];
  return (
    <span className={cx("font-dot tabular-nums leading-none", className)}>
      {prefix}
      {whole}
      {cents && <span className="opacity-35">{cents}</span>}
    </span>
  );
}

/** Dot grid that lights `filled` (0..1) of its dots, filling bottom-up by column like a bar. */
export function DotGrid({
  filled,
  cols = 7,
  rows = 4,
  mode = "fill",
  bars,
}: {
  filled?: number;
  cols?: number;
  rows?: number;
  mode?: "fill" | "bars";
  bars?: number[];
}) {
  const total = cols * rows;
  const lit = Math.round((filled ?? 0) * total);
  return (
    <div className="grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${cols}, 6px)` }} aria-hidden>
      {Array.from({ length: rows }).flatMap((_, r) =>
        Array.from({ length: cols }).map((_, c) => {
          let on: boolean;
          if (mode === "bars" && bars) {
            const h = Math.round((bars[c] ?? 0) * rows);
            on = rows - r <= h;
          } else {
            const idx = c * rows + (rows - 1 - r); // column-major, bottom-up
            on = idx < lit;
          }
          return (
            <span
              key={`${r}-${c}`}
              className={cx("h-[6px] w-[6px] rounded-full", on ? "bg-white shadow-[0_0_6px_rgba(255,255,255,0.7)]" : "bg-white/15")}
            />
          );
        }),
      )}
    </div>
  );
}

/** Segmented dotted progress bar with step labels. `active` is the current step index. */
export function DotProgress({
  steps,
  active,
  dotsPerStep = 12,
  done,
}: {
  steps: string[];
  active: number;
  dotsPerStep?: number;
  done?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-[5px]">
        {steps.flatMap((_, s) =>
          Array.from({ length: dotsPerStep }).map((__, d) => {
            const complete = done || s < active;
            const current = !done && s === active;
            return (
              <span
                key={`${s}-${d}`}
                className={cx(
                  "h-[5px] w-[5px] shrink-0 rounded-full bg-white",
                  complete ? "opacity-100" : current ? "dot-step" : "opacity-20",
                )}
                style={current ? { animationDelay: `${d * 120}ms`, animationIterationCount: "infinite", animationDirection: "alternate" } : undefined}
              />
            );
          }),
        )}
      </div>
      <div className="flex justify-between text-[11px]">
        {steps.map((s, i) => (
          <span key={s} className={cx(done || i <= active ? "text-white" : "text-white/35")}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

export const CHIP: Record<Status, { text: string; cls: string; dot: string }> = {
  ok: { text: "OK", cls: "bg-emerald-300/15 text-emerald-200", dot: "bg-emerald-300" },
  hard_to_sell: { text: "Hard to sell", cls: "bg-orange-300/15 text-orange-200", dot: "bg-orange-300" },
  fake: { text: "Fake", cls: "bg-rose-400/20 text-rose-200", dot: "bg-rose-400" },
  dead: { text: "Dead", cls: "bg-zinc-300/15 text-zinc-300", dot: "bg-zinc-400" },
  spam: { text: "Junk", cls: "bg-white/10 text-white/60", dot: "bg-white/50" },
  risky: { text: "Risky", cls: "bg-amber-300/15 text-amber-200", dot: "bg-amber-300" },
};

export function Chip({ status }: { status: Status }) {
  const c = CHIP[status];
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium", c.cls)}>
      <span className={cx("h-1.5 w-1.5 rounded-full", c.dot)} />
      {c.text}
    </span>
  );
}

export function TokenIcon({ src, symbol, size = 36 }: { src?: string | null; symbol: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken)
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-full bg-white/10 font-dot text-[11px] text-white/80"
        style={{ width: size, height: size }}
      >
        {(symbol || "?").slice(0, 2).toUpperCase()}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      onError={() => setBroken(true)}
      className="shrink-0 rounded-full bg-white/10 object-cover"
      style={{ width: size, height: size }}
    />
  );
}

/** Bottom sheet (mobile) / centered sheet (desktop). Closes on backdrop click or Escape. */
export function Sheet({
  open,
  onClose,
  children,
  title,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  // Portal to <body> so a sheet opened from inside another sheet isn't trapped by its transform.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label={title}>
      <button aria-label="Close" className="sheet-backdrop fade-enter absolute inset-0" onClick={onClose} />
      <div className="sheet-panel sheet-enter relative max-h-[88vh] w-full max-w-[440px] overflow-y-auto rounded-t-[30px] p-5 pb-8 sm:rounded-[30px]">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/25 sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <span className="text-sm font-medium text-white/80">{title}</span>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const noopSubscribe = () => () => {};

/** "Swipe to confirm" slider. Drag the knob to the end (or press Enter on it). */
export function SwipeToConfirm({
  label,
  onConfirm,
  disabled,
}: {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState<null | { start: number; base: number }>(null);
  const KNOB = 52;
  const max = () => (track.current ? track.current.clientWidth - KNOB - 8 : 200);

  const finish = (val: number) => {
    if (val >= max() * 0.9) {
      setX(max());
      onConfirm();
    } else setX(0);
    setDrag(null);
  };

  return (
    <div
      ref={track}
      className={cx("glass relative h-[60px] select-none overflow-hidden rounded-full", disabled && "opacity-50")}
      onPointerMove={(e) => {
        if (!drag) return;
        setX(Math.max(0, Math.min(max(), drag.base + e.clientX - drag.start)));
      }}
      onPointerUp={() => drag && finish(x)}
      onPointerCancel={() => drag && finish(0)}
      onPointerLeave={() => drag && finish(x)}
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-violet-500/50 to-violet-300/30"
        style={{ width: x + KNOB + 4 }}
      />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center pl-10 text-sm text-white/70">
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        className="glass-hi absolute top-1 left-1 flex h-[52px] w-[52px] touch-none items-center justify-center rounded-full text-xl text-white"
        style={{ transform: `translateX(${x}px)`, transition: drag ? "none" : "transform .25s ease" }}
        onPointerDown={(e) => {
          if (disabled) return;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setDrag({ start: e.clientX, base: x });
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setX(max());
            onConfirm();
          }
        }}
      >
        →
      </button>
    </div>
  );
}
