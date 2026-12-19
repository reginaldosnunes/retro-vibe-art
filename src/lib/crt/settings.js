// Perfis compatíveis com o cool-retro-term e conversão para uniforms.
// Fórmulas espelham app/qml/ApplicationSettings.qml, ShaderTerminal.qml e TerminalFrame.qml.

// Valores padrão de ApplicationSettings.qml (usados quando o perfil não define a chave).
export const PROFILE_DEFAULTS = {
  backgroundColor: "#000000",
  fontColor: "#ff8100",
  frameColor: "#ffffff",
  ambientLight: 0.2,
  contrast: 0.8,
  brightness: 0.5,
  staticNoise: 0.12,
  screenCurvature: 0.3,
  glowingLine: 0.2,
  burnIn: 0.25,
  bloom: 0.55,
  chromaColor: 0.25,
  saturationColor: 0.25,
  jitter: 0.2,
  horizontalSync: 0.08,
  flickering: 0.1,
  rgbShift: 0.0,
  frameShininess: 0.2,
  frameSize: 0.2,
  screenRadius: 0.2,
  rasterization: 0,
};

export const PROFILE_KEYS = Object.keys(PROFILE_DEFAULTS);

// Opções específicas de foto/vídeo (não existem no terminal).
export const OUTPUT_DEFAULTS = {
  virtualLines: 360,      // "linhas" da tela virtual (resolução do conteúdo)
  pixelated: false,       // amostragem nearest da tela virtual
  originalColors: false,  // ignora a conversão para a cor do fósforo
  effectsFps: 20,         // o app atualiza o tempo a cada 3 frames (~20 Hz)
  outputSize: 1080,       // lado menor da saída; 0 = original
  effectOpacity: 1,       // 1 = só o efeito; 0 = imagem original (mantém curvatura e moldura)
};

// Aceita perfis de versões antigas (rbgShift, frameName).
export function normalizeProfile(raw) {
  const p = { ...PROFILE_DEFAULTS };
  const src = { ...raw };
  if (src.rgbShift === undefined && src.rbgShift !== undefined) src.rgbShift = src.rbgShift;
  if (src.frameName !== undefined && src.frameSize === undefined) {
    if (src.frameName === "NO_FRAME") {
      src.frameSize = 0;
      src.frameShininess = 0;
    } else if (/BLACK/.test(src.frameName)) {
      src.frameColor = "#262626";
    } else if (/WHITE/.test(src.frameName)) {
      src.frameColor = "#ffffff";
    }
  }
  for (const k of PROFILE_KEYS) {
    if (src[k] === undefined) continue;
    if (typeof PROFILE_DEFAULTS[k] === "number") {
      const v = Number(src[k]);
      if (Number.isFinite(v)) p[k] = v;
    } else if (typeof src[k] === "string" && /^#[0-9a-f]{6}/i.test(src[k])) {
      p[k] = src[k].slice(0, 7).toLowerCase();
    }
  }
  p.rasterization = Math.max(0, Math.min(4, Math.round(p.rasterization)));
  return p;
}

// Exporta no formato do cool-retro-term (profileVersion 2).
export function toCrtProfile(p, name) {
  const out = { name, version: 2 };
  for (const k of PROFILE_KEYS) out[k] = p[k];
  return out;
}

// ------------------------------------------------------------------ cores
export function hexToRgb(s) {
  return [1, 3, 5].map((i) => parseInt(s.substring(i, i + 2), 16) / 255);
}
const mix = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lint = (a, b, t) => (1 - t) * a + t * b;
const smoothstep = (lo, hi, v) => {
  const x = clamp01((v - lo) / (hi - lo));
  return x * x * (3 - 2 * x);
};

export function derivedColors(p) {
  const font = hexToRgb(p.fontColor);
  const bg = hexToRgb(p.backgroundColor);
  const saturated = mix(font, [1, 1, 1], p.saturationColor * 0.5);
  const k = 0.7 + p.contrast * 0.3;
  const fontColor = mix(bg, saturated, k);
  const backgroundColor = mix(saturated, bg, k);

  // TerminalFrame.qml
  const staticFrame = hexToRgb(p.frameColor).map((v) => clamp01(v + 0.1));
  const light = mix(fontColor, backgroundColor, 0.2);
  const frameColor = mix(light.map((v) => clamp01(v * 0.2)), staticFrame, 0.125 + 0.75 * p.ambientLight);
  return { fontColor, backgroundColor, frameColor };
}

// Tudo que depende de "pixels de janela" é calculado como se a saída fosse uma
// janela de média 1024 px (normalizedWindowScale = 1). Assim preview e export ficam iguais.
const REF_WINDOW = 1024;
const TOTAL_FONT_SCALING = 0.75;
const SCREEN_CURVATURE_SIZE = 0.6;

export function computeState(p, o, outW, outH) {
  const refScale = REF_WINDOW / (0.5 * outW + 0.5 * outH);
  const refW = outW * refScale;
  const refH = outH * refScale;

  const vh = Math.max(16, Math.round(o.virtualLines));
  const vw = Math.max(16, Math.round(vh * (outW / outH)));

  const frameSize = p.frameSize * 0.05;
  const frameShininess = p.frameShininess * 0.5;
  const screenCurvature = p.screenCurvature * SCREEN_CURVATURE_SIZE;
  const frameEnabled = p.ambientLight > 0 || p.frameSize > 0 || p.screenCurvature > 0;
  const loadBloom = p.bloom > 0 || p.frameShininess > 0;
  const bloom = loadBloom ? p.bloom * 2.5 : 0;
  const colors = derivedColors(p);
  const screenDensity = Math.min(outW / vw, outH / vh);
  const effectOpacity = Math.min(1, Math.max(0, o.effectOpacity ?? 1));

  return {
    outW, outH, vw, vh,
    frameEnabled, loadBloom,
    burnInEnabled: p.burnIn > 0,
    pixelated: !!o.pixelated,
    effectsFps: o.effectsFps,
    burnInTime: 1 / lint(0.16, 1.6, p.burnIn),
    defines: {
      dynamic: {
        CRT_RASTER_MODE: p.rasterization,
        CRT_BURN_IN: p.burnIn > 0 ? 1 : 0,
        CRT_DISPLAY_FRAME: frameEnabled ? 1 : 0,
        CRT_CHROMA: p.chromaColor > 0 ? 1 : 0,
        CRT_ORIGINAL_COLORS: o.originalColors ? 1 : 0,
        CRT_MIX: effectOpacity < 1 ? 1 : 0,
      },
      static: {
        CRT_RGB_SHIFT: p.rgbShift > 0 ? 1 : 0,
        CRT_BLOOM: p.bloom > 0 ? 1 : 0,
        CRT_CURVATURE: p.screenCurvature > 0 || frameSize > 0 ? 1 : 0,
        CRT_FRAME_SHININESS: frameShininess > 0 ? 1 : 0,
      },
    },
    static: {
      screenCurvature,
      rgbShift: p.rgbShift * (4.0 / refW) * TOTAL_FONT_SCALING,
      frameShininess,
      frameSize,
      screen_brightness: lint(0.5, 1.5, p.brightness),
      bloom,
    },
    dynamic: {
      fontColor: [...colors.fontColor, 1],
      backgroundColor: [...colors.backgroundColor, 1],
      virtualResolution: [vw, vh],
      rasterizationIntensity: smoothstep(2.0, 4.0, screenDensity),
      staticNoise: p.staticNoise,
      screenCurvature,
      glowingLine: p.glowingLine * 0.2,
      chromaColor: p.chromaColor,
      jitterDisplacement: [0.007 * p.jitter, 0.002 * p.jitter],
      jitter: p.jitter,
      flickering: p.flickering,
      horizontalSync: p.horizontalSync,
      horizontalSyncStrength: lint(0.05, 0.35, p.horizontalSync),
      scaleNoiseSize: [(refW * 0.75) / (512 * TOTAL_FONT_SCALING), (refH * 0.75) / (512 * TOTAL_FONT_SCALING)],
      frameSize,
      bloom,
      effectOpacity,
    },
    frame: {
      screenCurvature,
      frameColor: [...colors.frameColor, 1],
      frameSize,
      screenRadius: lint(4.0, 120.0, p.screenRadius),
      viewportSize: [refW, refH],
      ambientLight: p.ambientLight,
      frameShininess,
    },
  };
}
