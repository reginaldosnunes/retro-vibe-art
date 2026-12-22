import { useEffect, useState } from "react";
import { Circle, Eye, Film, Gamepad2, ImageDown, Maximize, Minimize, Pause, Play, Repeat, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { engine, fmtTime, LOOP_SECONDS } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";

function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Contador da gravação da câmera (atualiza só enquanto grava). */
function useElapsed(since: number | null) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (since === null) return;
    const id = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(id);
  }, [since]);
  return since === null ? 0 : Math.max(0, (now - since) / 1000);
}

export function PreviewToolbar() {
  const s = useEngine();
  const isVideo = s.source?.kind === "video";
  const isCamera = s.source?.kind === "camera";
  const isEmulator = s.source?.kind === "emulator";
  const isScreen = s.source?.kind === "screen";
  const isLive = isCamera || isScreen || isEmulator;
  const recording = isLive && s.recordingSince !== null;
  const elapsed = useElapsed(s.recordingSince);
  const busy = s.exporting || !s.ready;

  return (
    <header className="bg-background/80 flex h-12 shrink-0 items-center gap-2 border-b px-3 backdrop-blur select-none">
      <Tip label={t("toolbar.toggleSidebar")}>
        <SidebarTrigger className="-ml-1" />
      </Tip>
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-5" />

      {isVideo && (
        <div className="flex min-w-0 items-center gap-2">
          <Tip label={s.playing ? t("toolbar.pause") : t("toolbar.play")}>
            <Button variant="ghost" size="icon-sm" onClick={() => engine.togglePlay()} disabled={s.exporting}>
              {s.playing ? <Pause /> : <Play />}
            </Button>
          </Tip>
          {/* O Tooltip sobrescreve data-state do Toggle; por isso o estilo usa aria-pressed. */}
          <Tip label={s.output.loop ? t("toolbar.loopOn") : t("toolbar.loopOff")}>
            <Toggle
              size="sm"
              variant="outline"
              pressed={s.output.loop}
              onPressedChange={(v) => engine.setOutput("loop", v)}
              disabled={s.exporting}
              aria-label="Loop"
              className="aria-pressed:border-primary/60 aria-pressed:bg-primary/10 aria-pressed:text-primary"
            >
              <Repeat />
            </Toggle>
          </Tip>
          <Slider
            className="w-40 lg:w-64"
            min={0}
            max={1}
            step={0.001}
            value={[s.duration ? s.currentTime / s.duration : 0]}
            onValueChange={([v]) => engine.seek(v)}
            disabled={s.exporting}
            aria-label={t("toolbar.seek")}
          />
          <span className="text-muted-foreground w-24 shrink-0 font-mono text-xs tabular-nums">
            {fmtTime(s.currentTime)} / {fmtTime(s.duration)}
          </span>
        </div>
      )}

      {isEmulator && (
        <div className="flex min-w-0 items-center gap-2">
          <Tip label={s.playing ? t("toolbar.pauseGame") : t("toolbar.resumeGame")}>
            <Button variant="ghost" size="icon-sm" onClick={() => engine.toggleEmulatorPause()}>
              {s.playing ? <Pause /> : <Play />}
            </Button>
          </Tip>
          <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
            <Gamepad2 className="text-primary size-4 shrink-0" />
            <span className="text-foreground font-mono font-semibold">{s.source?.system}</span>
            <span className="truncate">{s.source?.name}</span>
          </span>
          {recording && (
            <span className="text-destructive flex shrink-0 items-center gap-1.5 font-mono text-xs font-semibold tracking-wider">
              <span className="bg-destructive size-2 animate-pulse rounded-full" />
              REC {fmtTime(elapsed)}
            </span>
          )}
        </div>
      )}

      {(isCamera || isScreen) && (
        <span className="text-destructive flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider">
          <span className="bg-destructive size-2 animate-pulse rounded-full" />
          {recording ? `REC ${fmtTime(elapsed)}` : t("toolbar.live")}
        </span>
      )}

      <div className="ml-auto flex items-center gap-2">
        <div className="mr-1 flex items-center gap-2">
          <Switch id="animate" checked={s.animate} onCheckedChange={(v) => engine.setAnimate(v)} />
          <Label htmlFor="animate" className="text-muted-foreground hidden text-xs font-normal sm:flex">
            {t("toolbar.animate")}
          </Label>
        </div>

        <Tip label={t("toolbar.holdOriginal")}>
          <Button
            variant={s.comparing ? "secondary" : "ghost"}
            size="sm"
            onPointerDown={() => engine.setComparing(true)}
            onPointerUp={() => engine.setComparing(false)}
            onPointerLeave={() => engine.setComparing(false)}
            onPointerCancel={() => engine.setComparing(false)}
            disabled={busy}
          >
            <Eye />
            <span className="hidden lg:inline">{t("toolbar.original")}</span>
          </Button>
        </Tip>

        <Tip label={t("toolbar.fullscreen")}>
          <Button variant="ghost" size="icon-sm" onClick={() => engine.toggleFullscreen()} disabled={busy}>
            {s.fullscreen ? <Minimize /> : <Maximize />}
          </Button>
        </Tip>

        <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-5" />

        <Button variant="outline" size="sm" onClick={() => engine.exportPng()} disabled={busy}>
          <ImageDown />
          <span className="hidden md:inline">{t("toolbar.savePng")}</span>
        </Button>
        {isLive ? (
          <Tip label={t("toolbar.recordHint")}>
            <Button
              size="sm"
              variant={recording ? "destructive" : "default"}
              onClick={() => engine.toggleRecording()}
              disabled={!s.ready || (s.exporting && !recording)}
              className="min-w-28"
            >
              {recording ? <Square className="fill-current" /> : <Circle className="fill-current" />}
              {recording ? t("toolbar.stop", { time: fmtTime(elapsed) }) : t("toolbar.record")}
            </Button>
          </Tip>
        ) : (
          <Button size="sm" onClick={() => engine.exportVideo()} disabled={busy}>
            <Film />
            {s.exporting
              ? t("toolbar.recording")
              : isVideo
                ? t("toolbar.exportVideo")
                : t("toolbar.exportLoop", { seconds: LOOP_SECONDS })}
          </Button>
        )}
      </div>
    </header>
  );
}
