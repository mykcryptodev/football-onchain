import { Minus, Plus, Shuffle } from "lucide-react";

import { Button } from "@/components/ui/button";

interface QuickPickProps {
  /** Squares selected so far, by hand or by quick pick. */
  count: number;
  available: number;
  disabled?: boolean;
  onChange: (count: number) => void;
  onShuffle: () => void;
}

export function QuickPick({
  count,
  available,
  disabled = false,
  onChange,
  onShuffle,
}: QuickPickProps) {
  const presets = [1, 5, 10].filter(preset => preset < available);
  const step = "size-14 rounded-2xl [&_svg]:size-6!";

  return (
    <section
      aria-labelledby="quick-pick"
      className="mb-6 rounded-3xl border bg-card/80 p-4 sm:p-6"
    >
      <h2
        className="text-center text-lg font-semibold tracking-tight"
        id="quick-pick"
      >
        How many squares?
      </h2>
      <div className="flex items-center justify-between py-2">
        <Button
          aria-label="One fewer square"
          className={step}
          disabled={disabled || count === 0}
          type="button"
          variant="secondary"
          onClick={() => onChange(count - 1)}
        >
          <Minus />
        </Button>
        <output
          aria-label={`${count} selected`}
          className="text-7xl font-extrabold leading-none tracking-tighter tabular-nums"
        >
          <span key={count} className="selection-total inline-block">
            {count}
          </span>
        </output>
        <Button
          aria-label="One more square"
          className={step}
          disabled={disabled || count >= available}
          type="button"
          variant="secondary"
          onClick={() => onChange(count + 1)}
        >
          <Plus />
        </Button>
      </div>
      <div className="mt-2 grid auto-cols-fr grid-flow-col gap-2">
        {[...presets, available].map((preset, index) => (
          <Button
            key={index}
            aria-pressed={count === preset}
            className="h-11 px-2 font-semibold tabular-nums"
            disabled={disabled}
            type="button"
            variant={count === preset ? "default" : "secondary"}
            onClick={() => onChange(preset)}
          >
            {preset === available ? `All ${available}` : preset}
          </Button>
        ))}
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          We pick at random. The numbers are drawn later, so every square has
          the same odds. Tap the board to choose your own.
        </p>
        {count > 0 && count < available && (
          <Button
            className="h-11 shrink-0 px-2 text-primary"
            disabled={disabled}
            type="button"
            variant="ghost"
            onClick={onShuffle}
          >
            <Shuffle aria-hidden /> Shuffle
          </Button>
        )}
      </div>
    </section>
  );
}
