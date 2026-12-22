import { useEffect, useId, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ASPECT_PRESETS, engine, parseAspect } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";

const CUSTOM = "__custom__";

/** Proporção da imagem, para qualquer fonte: a da mídia, uma da lista ou uma personalizada. */
export function AspectControl() {
  const { aspect, exporting, ready } = useEngine();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const focusInput = useRef(false);
  const isPreset = aspect === "auto" || ASPECT_PRESETS.includes(aspect);
  const [custom, setCustom] = useState(!isPreset);
  const [text, setText] = useState(isPreset ? "" : aspect);
  const invalid = text.trim() !== "" && !parseAspect(text);

  // Proporção trocada por fora (ex.: voltou a "auto"): sincroniza o campo.
  useEffect(() => {
    if (aspect === "auto" || ASPECT_PRESETS.includes(aspect)) setCustom(false);
    else setText(aspect);
  }, [aspect]);

  // Escolheu "Personalizada…": foco no campo assim que ele aparece, com o texto selecionado.
  useEffect(() => {
    if (!custom || !focusInput.current) return;
    focusInput.current = false;
    const id = setTimeout(() => inputRef.current?.select(), 0);
    return () => clearTimeout(id);
  }, [custom]);

  const apply = () => {
    const v = text.trim().replace(/\s+/g, "");
    if (v && parseAspect(v)) engine.setAspect(v);
  };

  return (
    <div className="grid gap-2 px-2 pt-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-muted-foreground text-xs font-normal" title={t("aspect.hint")}>
          {t("aspect.label")}
        </Label>
        <Select
          value={custom ? CUSTOM : aspect}
          disabled={exporting || !ready}
          onValueChange={(v) => {
            if (v === CUSTOM) {
              focusInput.current = true;
              setCustom(true);
              if (!text) setText(aspect === "auto" ? "" : aspect);
              return;
            }
            setCustom(false);
            engine.setAspect(v);
          }}
        >
          <SelectTrigger id={id} size="sm" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            onCloseAutoFocus={(e) => {
              // Indo para o campo personalizado, o Select não devolve o foco ao botão.
              if (focusInput.current || custom) e.preventDefault();
            }}
          >
            <SelectItem value="auto">{t("aspect.auto")}</SelectItem>
            <SelectSeparator />
            {ASPECT_PRESETS.map((a) => (
              <SelectItem key={a} value={a}>
                {a}
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value={CUSTOM}>{t("aspect.custom")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {custom && (
        <Input
          ref={inputRef}
          value={text}
          placeholder={t("aspect.placeholder")}
          aria-label={t("aspect.custom")}
          aria-invalid={invalid}
          disabled={exporting}
          className="h-8 font-mono text-xs"
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={apply}
          onKeyDown={(e) => e.key === "Enter" && apply()}
        />
      )}
    </div>
  );
}
