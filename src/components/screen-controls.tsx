import { MonitorX, RefreshCw } from "lucide-react";

import { VideoControls } from "@/components/video-controls";
import { Button } from "@/components/ui/button";
import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";

/** Opções da aba capturada: logo de emissora, trocar de aba e parar a captura. */
export function ScreenControls() {
  const { exporting } = useEngine();

  return (
    <div className="grid gap-2 pb-1">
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
