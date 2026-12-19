import { useId } from "react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { engine, type EngineState, type OutputKey, type ProfileKey } from "@/engine/engine";
import type { ControlDef } from "@/engine/controls";
import { hasKey, t } from "@/i18n";

function readValue(state: EngineState, c: ControlDef): unknown {
  return c.target === "param" ? state.params[c.key as ProfileKey] : state.output[c.key as OutputKey];
}

function write(c: ControlDef, value: unknown) {
  if (c.target === "param") engine.setParam(c.key as ProfileKey, value as never);
  else engine.setOutput(c.key as OutputKey, value as never);
}

export function ControlRow({ control: c, state, disabled }: { control: ControlDef; state: EngineState; disabled?: boolean }) {
  const id = useId();
  const value = readValue(state, c);

  const label = (
    <Label htmlFor={id} className="text-muted-foreground text-xs font-normal" title={c.hint && t(c.hint)}>
      {t(c.label)}
    </Label>
  );

  if (c.type === "range") {
    const int = c.int ?? false;
    const num = Number(value);
    return (
      <div className="grid gap-2 py-1">
        <div className="flex items-center justify-between">
          {label}
          <span className="text-foreground/80 font-mono text-[11px] tabular-nums">
            {int ? num : num.toFixed(2)}
          </span>
        </div>
        <Slider
          id={id}
          min={c.min ?? 0}
          max={c.max ?? 1}
          step={c.step ?? 0.01}
          value={[num]}
          disabled={disabled}
          onValueChange={([v]) => write(c, v)}
        />
      </div>
    );
  }

  if (c.type === "color") {
    const color = String(value);
    return (
      <div className="flex items-center justify-between py-1">
        {label}
        <label
          className="border-input dark:bg-input/30 hover:bg-input/50 flex h-7 cursor-pointer items-center gap-2 rounded-md border px-2 transition-colors"
          title={c.hint && t(c.hint)}
        >
          <span className="size-4 rounded-sm border border-white/20" style={{ background: color }} />
          <span className="font-mono text-[11px] uppercase">{color}</span>
          <input
            id={id}
            type="color"
            value={color}
            disabled={disabled}
            onChange={(e) => write(c, e.target.value)}
            className="sr-only"
          />
        </label>
      </div>
    );
  }

  if (c.type === "switch") {
    return (
      <div className="flex items-center justify-between py-1">
        {label}
        <Switch id={id} checked={!!value} disabled={disabled} onCheckedChange={(v) => write(c, v)} />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 py-1">
      {label}
      <Select
        value={String(value)}
        disabled={disabled}
        onValueChange={(v) => write(c, c.int ? Number(v) : v)}
      >
        <SelectTrigger id={id} size="sm" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {c.options.map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {hasKey(l) ? t(l) : l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
