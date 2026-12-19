import { FolderOpen, Pause, Play, Power, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { hasKey, t } from "@/i18n";

// Tecla → ação; cada item é uma chave de tradução ou um texto literal.
const KEYS: [string, string][] = [
  ["emu.key.arrows", "emu.action.dpad"],
  ["X", "A"],
  ["Z", "B"],
  ["Enter", "Start"],
  ["Shift", "Select"],
  ["emu.key.space", "emu.action.pause"],
  ["Esc", "emu.action.release"],
];
const tr = (s: string) => (hasKey(s) ? t(s) : s);

/** Opções do emulador ativo: pausa, reset, trocar de jogo, desligar e mapa de teclas. */
export function EmulatorControls({ onChangeRom }: { onChangeRom: () => void }) {
  const { source, playing, exporting } = useEngine();

  return (
    <div className="grid gap-2 px-2 pt-2">
      <p className="text-muted-foreground truncate text-xs" title={source?.name}>
        <span className="text-primary font-mono font-semibold">{source?.system}</span> · {source?.name}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => engine.toggleEmulatorPause()}>
          {playing ? <Pause /> : <Play />} {playing ? t("emu.pause") : t("emu.resume")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => engine.resetEmulator()} title={t("emu.resetHint")}>
          <RotateCcw /> {t("emu.reset")}
        </Button>
        <Button variant="outline" size="sm" onClick={onChangeRom} disabled={exporting}>
          <FolderOpen /> {t("emu.changeRom")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => engine.closeEmulator()} disabled={exporting}>
          <Power /> {t("emu.off")}
        </Button>
      </div>
      <dl className="text-muted-foreground grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pt-1 text-[11px]">
        {KEYS.map(([k, v]) => (
          <div key={k} className="contents">
            <dt>
              <kbd className="bg-muted text-foreground/80 rounded px-1 font-mono text-[10px]">{tr(k)}</kbd>
            </dt>
            <dd>{tr(v)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground text-[11px]">{t("emu.gamepads")}</p>
    </div>
  );
}
