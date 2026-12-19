import { useId } from "react";
import { CameraOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";

// Valor do Select para "câmera padrão do sistema" (Radix não aceita value vazio).
const DEFAULT_CAMERA = "__default__";

/** Opções da câmera ativa: dispositivo, espelho, microfone e desligar. */
export function CameraControls() {
  const { cameras, output, exporting } = useEngine();
  const mirrorId = useId();
  const micId = useId();

  return (
    <div className="grid gap-2 px-2 pt-2">
      <Select
        value={output.cameraId || DEFAULT_CAMERA}
        onValueChange={(v) => engine.setOutput("cameraId", v === DEFAULT_CAMERA ? "" : v)}
        disabled={exporting}
      >
        <SelectTrigger size="sm" className="w-full" aria-label={t("camera.device")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_CAMERA}>{t("camera.default")}</SelectItem>
          {cameras.map((c) => (
            <SelectItem key={c.deviceId} value={c.deviceId}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="flex items-center justify-between py-0.5">
        <Label htmlFor={mirrorId} className="text-muted-foreground text-xs font-normal">
          {t("camera.mirror")}
        </Label>
        <Switch id={mirrorId} checked={output.cameraMirror} onCheckedChange={(v) => engine.setOutput("cameraMirror", v)} />
      </div>
      <div className="flex items-center justify-between py-0.5">
        <Label
          htmlFor={micId}
          className="text-muted-foreground text-xs font-normal"
          title={t("camera.micHint")}
        >
          {t("camera.mic")}
        </Label>
        <Switch
          id={micId}
          checked={output.cameraMic}
          disabled={exporting}
          onCheckedChange={(v) => engine.setOutput("cameraMic", v)}
        />
      </div>

      <Button variant="outline" size="sm" onClick={() => engine.closeCamera()} disabled={exporting}>
        <CameraOff /> {t("camera.off")}
      </Button>
    </div>
  );
}
