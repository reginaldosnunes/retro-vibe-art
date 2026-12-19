import { useId, useRef } from "react";
import { ImageUp, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";

/** Opções do vídeo aberto: logo de emissora no canto superior direito. */
export function VideoControls() {
  const { output, customLogo, exporting } = useEngine();
  const logoId = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-2 px-2 pt-2">
      <div className="flex items-center justify-between py-0.5">
        <Label htmlFor={logoId} className="text-muted-foreground text-xs font-normal" title={t("logo.hint")}>
          {t("logo.show")}
        </Label>
        <Switch
          id={logoId}
          checked={output.videoLogo}
          disabled={exporting}
          onCheckedChange={(v) => engine.setOutput("videoLogo", v)}
        />
      </div>
      {output.videoLogo && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={exporting}
            onClick={() => fileRef.current?.click()}
          >
            <ImageUp /> {t("logo.change")}
          </Button>
          {customLogo && (
            <Button
              variant="outline"
              size="sm"
              disabled={exporting}
              title={t("logo.reset")}
              aria-label={t("logo.reset")}
              onClick={() => engine.resetLogoImage()}
            >
              <RotateCcw />
            </Button>
          )}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        hidden
        accept="image/png,image/svg+xml,image/webp,image/gif,image/jpeg"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) engine.setLogoImage(file);
        }}
      />
    </div>
  );
}
