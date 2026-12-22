import { useId } from "react";
import { MonitorX, RefreshCw } from "lucide-react";

import { VideoControls } from "@/components/video-controls";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";

/** Opções da captura de tela (aba, janela ou tela): logo, corte das faixas pretas, trocar e parar. */
export function ScreenControls() {
  const { output, exporting, aspect } = useEngine();
  const aspectLocked = aspect !== "auto"; // uma proporção escolhida substitui o corte automático
  const cropId = useId();

  return (
    <div className="grid gap-2 pt-2 pb-1">
      <div className="flex items-center justify-between px-2 py-0.5">
        <Label htmlFor={cropId} className="text-muted-foreground text-xs font-normal" title={t(aspectLocked ? "screen.autoCropLocked" : "screen.autoCropHint")}>
          {t("screen.autoCrop")}
        </Label>
        <Switch
          id={cropId}
          checked={output.screenAutoCrop && !aspectLocked}
          disabled={exporting || aspectLocked}
          title={aspectLocked ? t("screen.autoCropLocked") : undefined}
          onCheckedChange={(v) => engine.setOutput("screenAutoCrop", v)}
        />
      </div>
      <VideoControls />
      <p className="text-muted-foreground px-2 text-xs leading-snug">{t("screen.tip")}</p>
      <div className="grid grid-cols-2 gap-2 px-2">
        <Button variant="outline" size="sm" onClick={() => engine.openScreen()} disabled={exporting}>
          <RefreshCw /> {t("screen.change")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => engine.closeScreen()} disabled={exporting}>
          <MonitorX /> {t("screen.stop")}
        </Button>
      </div>
    </div>
  );
}
