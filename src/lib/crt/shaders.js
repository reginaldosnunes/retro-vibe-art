// Shaders portados do cool-retro-term (https://github.com/Swordfish90/cool-retro-term)
// Copyright (c) 2013-2021 Filippo Scognamiglio — GPL-3.0-or-later.
// Adaptados de GLSL 440 (Qt RHI) para GLSL ES 3.00 (WebGL2).
//
// Convenção de coordenadas: qt_TexCoord0.y = 0 é o topo da imagem (igual ao Qt).

const HEADER = (defines = {}) =>
  "#version 300 es\n" +
  Object.entries(defines).map(([k, v]) => `#define ${k} ${v}\n`).join("") +
  "precision highp float;\nprecision highp sampler2D;\n";

// Vértice genérico. uFlipY = 1 quando o destino é o canvas (origem embaixo).
const QUAD_VS_BODY = `
in vec2 aPos;
uniform float uFlipY;
out vec2 qt_TexCoord0;
void main() {
    qt_TexCoord0 = vec2(aPos.x * 0.5 + 0.5, mix(aPos.y * 0.5 + 0.5, 0.5 - aPos.y * 0.5, uFlipY));
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// ---------------------------------------------------------------- utilitários
const COPY_FS = `
in vec2 qt_TexCoord0;
out vec4 fragColor;
uniform sampler2D src;
uniform float uMirror; // 1 = espelha na horizontal (câmera frontal)
void main() {
    vec2 uv = vec2(mix(qt_TexCoord0.x, 1.0 - qt_TexCoord0.x, uMirror), qt_TexCoord0.y);
    fragColor = vec4(texture(src, uv).rgb, 1.0);
}`;

// Substitui o FastBlur (Qt5Compat) usado para o bloom. Borda transparente.
const BLUR_FS = `
in vec2 qt_TexCoord0;
out vec4 fragColor;
uniform sampler2D src;
uniform vec2 dir;     // passo de 1 texel na direção do blur
uniform float sigma;
void main() {
    vec4 sum = vec4(0.0);
    float wsum = 0.0;
    for (int i = -24; i <= 24; i++) {
        float fi = float(i);
        float w = exp(-0.5 * fi * fi / (sigma * sigma));
        vec2 uv = qt_TexCoord0 + dir * fi;
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        sum += texture(src, uv) * inside * w;
        wsum += w;
    }
    fragColor = sum / wsum;
}`;

// ---------------------------------------------------------------- burn_in.frag
const BURN_IN_FS = `
in vec2 qt_TexCoord0;
out vec4 fragColor;
uniform float burnInLastUpdate;
uniform float burnInTime;
uniform float prevLastUpdate;
uniform sampler2D txt_source;
uniform sampler2D burnInSource;

float rgb2grey(vec3 v) { return dot(v, vec3(0.21, 0.72, 0.04)); }

void main() {
    vec2 coords = qt_TexCoord0;
    vec3 txtColor = texture(txt_source, coords).rgb;
    vec4 accColor = texture(burnInSource, coords);
    float prevMask = accColor.a;
    float blurDecay = clamp((burnInLastUpdate - prevLastUpdate) * burnInTime, 0.0, 1.0);
    blurDecay = max(0.0, blurDecay - prevMask);
    vec3 color = max(accColor.rgb - vec3(blurDecay), txtColor);
    float currMask = step(rgb2grey(color), rgb2grey(txtColor));
    fragColor = vec4(color, currMask);
}`;

// ---------------------------------------------------------- terminal_frame.frag
const FRAME_FS = `
in vec2 qt_TexCoord0;
out vec4 fragColor;
uniform float screenCurvature;
uniform vec4 frameColor;
uniform float frameSize;
uniform float screenRadius;
uniform vec2 viewportSize;
uniform float ambientLight;
uniform float frameShininess;

float min2(vec2 v) { return min(v.x, v.y); }
float prod2(vec2 v) { return v.x * v.y; }
float rand2(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }

vec2 distortCoordinates(vec2 coords){
    vec2 paddedCoords = coords * (vec2(1.0) + frameSize * 2.0) - frameSize;
    vec2 cc = (paddedCoords - vec2(0.5));
    float dist = dot(cc, cc) * screenCurvature;
    return (paddedCoords + cc * (1.0 + dist) * dist);
}

float roundedRectSdfPixels(vec2 p, vec2 topLeft, vec2 bottomRight, float radiusPixels) {
    vec2 sizePixels = (bottomRight - topLeft) * viewportSize;
    vec2 centerPixels = (topLeft + bottomRight) * 0.5 * viewportSize;
    vec2 localPixels = p * viewportSize - centerPixels;
    vec2 halfSize = sizePixels * 0.5 - vec2(radiusPixels);
    vec2 d = abs(localPixels) - halfSize;
    return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0) - radiusPixels;
}

void main() {
    vec2 staticCoords = qt_TexCoord0;
    vec2 coords = distortCoordinates(staticCoords);

    float screenRadiusPixels = screenRadius;
    float edgeSoftPixels = 1.0;
    float seamWidth = max(screenRadiusPixels, 0.5) / min2(viewportSize);

    float e = min(smoothstep(-seamWidth, seamWidth, coords.x - coords.y),
                  smoothstep(-seamWidth, seamWidth, coords.x - (1.0 - coords.y)));
    float s = min(smoothstep(-seamWidth, seamWidth, coords.y - coords.x),
                  smoothstep(-seamWidth, seamWidth, coords.x - (1.0 - coords.y)));
    float w = min(smoothstep(-seamWidth, seamWidth, coords.y - coords.x),
                  smoothstep(-seamWidth, seamWidth, (1.0 - coords.x) - coords.y));
    float n = min(smoothstep(-seamWidth, seamWidth, coords.x - coords.y),
                  smoothstep(-seamWidth, seamWidth, (1.0 - coords.x) - coords.y));

    float distPixels = roundedRectSdfPixels(coords, vec2(0.0), vec2(1.0), screenRadiusPixels);
    float frameShadow = (e * 0.66 + w * 0.66 + n * 0.33 + s);
    frameShadow *= smoothstep(0.0, edgeSoftPixels * 5.0, distPixels);

    float frameAlpha = 1.0 - frameShininess * 0.4;
    float inScreen = smoothstep(0.0, edgeSoftPixels, -distPixels);
    float alpha = mix(frameAlpha, mix(0.0, 0.3, ambientLight), inScreen);
    float glass = clamp(ambientLight * pow(prod2(coords * (1.0 - coords.yx)) * 25.0, 0.5) * inScreen, 0.0, 1.0);
    vec3 frameTint = frameColor.rgb * frameShadow;
    float noise = rand2(staticCoords * viewportSize) - 0.5;
    frameTint = clamp(frameTint + vec3(noise * 0.04), 0.0, 1.0);
    vec3 color = mix(frameTint, vec3(glass), inScreen);

    fragColor = vec4(color, alpha);
}`;

// --------------------------------------------------------- terminal_static.frag
const STATIC_FS = `
in vec2 qt_TexCoord0;
out vec4 fragColor;
uniform float screenCurvature;
uniform float rgbShift;
uniform float frameShininess;
uniform float frameSize;
uniform float screen_brightness;
uniform float bloom;
uniform sampler2D source;
uniform sampler2D bloomSource;

float max2(vec2 v) { return max(v.x, v.y); }
float min2(vec2 v) { return min(v.x, v.y); }
float rand2(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 distortCoordinates(vec2 coords){
    vec2 paddedCoords = coords * (vec2(1.0) + frameSize * 2.0) - frameSize;
    vec2 cc = (paddedCoords - vec2(0.5));
    float dist = dot(cc, cc) * screenCurvature;
    return (paddedCoords + cc * (1.0 + dist) * dist);
}

void main() {
    float shownDraw = 1.0;
    float isReflection = 0.0;
    float isScreen = 1.0;

    vec2 txt_coords = qt_TexCoord0;
#if CRT_CURVATURE == 1
    vec2 curvatureCoords = distortCoordinates(qt_TexCoord0);
    shownDraw = max2(step(vec2(0.0), curvatureCoords) - step(vec2(1.0), curvatureCoords));
    isScreen = min2(step(vec2(0.0), curvatureCoords) - step(vec2(1.0), curvatureCoords));
    isReflection = shownDraw - isScreen;
    txt_coords = curvatureCoords * (-1.0 + 2.0 * step(vec2(0.0), curvatureCoords) - 2.0 * step(vec2(1.0), curvatureCoords));
#endif

    vec3 txt_color = texture(source, txt_coords).rgb;

#if CRT_RGB_SHIFT == 1
    vec2 displacement = vec2(rgbShift, 0.0);
    vec3 rightColor = texture(source, txt_coords + displacement).rgb;
    vec3 leftColor = texture(source, txt_coords - displacement).rgb;
    txt_color.r = leftColor.r * 0.10 + rightColor.r * 0.30 + txt_color.r * 0.60;
    txt_color.g = leftColor.g * 0.20 + rightColor.g * 0.20 + txt_color.g * 0.60;
    txt_color.b = leftColor.b * 0.30 + rightColor.b * 0.10 + txt_color.b * 0.60;
#endif

    vec3 finalColor = txt_color * shownDraw;

    vec3 bloomColor = txt_color;
    float bloomAlpha = 0.0;
#if CRT_BLOOM == 1 || CRT_FRAME_SHININESS == 1
    vec4 bloomFullColor = texture(bloomSource, txt_coords);
    bloomColor = bloomFullColor.rgb;
    bloomAlpha = bloomFullColor.a;
#endif

#if CRT_BLOOM == 1
    vec3 bloomOnScreen = bloomColor * isScreen;
    finalColor += clamp(bloomOnScreen * bloom * bloomAlpha, 0.0, 0.5);
    float bloomScale = 1.0 + max(bloom, 0.0);
    finalColor /= bloomScale;
#endif

#if CRT_FRAME_SHININESS == 1
    vec3 reflectionColor = mix(bloomColor * bloomAlpha * 2.0, finalColor, frameShininess * 0.5);
    finalColor = mix(finalColor, reflectionColor, isReflection);
#endif

    finalColor *= screen_brightness;

    float noise = rand2(qt_TexCoord0) - 0.5;
    finalColor = clamp(finalColor + vec3(noise * 0.025), 0.0, 1.0);

    fragColor = vec4(finalColor, 1.0);
}`;

// -------------------------------------------------------- terminal_dynamic.vert
const DYNAMIC_VS_BODY = `
in vec2 aPos;
uniform float uFlipY;
uniform float time;
uniform float horizontalSync;
uniform float horizontalSyncStrength;
uniform float flickering;
uniform sampler2D noiseSource;
out vec2 qt_TexCoord0;
out float vBrightness;
out float vDistortionScale;
out float vDistortionFreq;

void main() {
    qt_TexCoord0 = vec2(aPos.x * 0.5 + 0.5, mix(aPos.y * 0.5 + 0.5, 0.5 - aPos.y * 0.5, uFlipY));

    vec2 coords = vec2(fract(time / 2.048), fract(time / 1048.576));
    vec4 initialNoiseTexel = textureLod(noiseSource, coords, 0.0);

    vBrightness = 1.0 + (initialNoiseTexel.g - 0.5) * flickering;

    float randval = horizontalSyncStrength - initialNoiseTexel.r;
    vDistortionScale = step(0.0, randval) * randval * horizontalSyncStrength * horizontalSync;
    vDistortionFreq = mix(4.0, 40.0, initialNoiseTexel.g) * step(0.0, horizontalSync);

    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// -------------------------------------------------------- terminal_dynamic.frag
const DYNAMIC_FS = `
in vec2 qt_TexCoord0;
in float vBrightness;
in float vDistortionScale;
in float vDistortionFreq;
out vec4 fragColor;

uniform float time;
uniform vec4 fontColor;
uniform vec4 backgroundColor;
uniform vec2 virtualResolution;
uniform float rasterizationIntensity;
uniform float burnInLastUpdate;
uniform float burnInTime;
uniform float staticNoise;
uniform float screenCurvature;
uniform float glowingLine;
uniform float chromaColor;
uniform vec2 jitterDisplacement;
uniform float jitter;
uniform float flickering;
uniform vec2 scaleNoiseSize;
uniform float frameSize;
uniform float bloom;
uniform float effectOpacity; // CRT_MIX: 0 = original, 1 = só o efeito
uniform float uMirror;

uniform sampler2D noiseSource;
uniform sampler2D screenBuffer;
uniform sampler2D burnInSource;
uniform sampler2D frameSource;
uniform sampler2D originalSource;

float rgb2grey(vec3 v) { return dot(v, vec3(0.21, 0.72, 0.04)); }

vec2 distortCoordinates(vec2 coords){
    vec2 paddedCoords = coords * (vec2(1.0) + frameSize * 2.0) - frameSize;
    vec2 cc = (paddedCoords - vec2(0.5));
    float dist = dot(cc, cc) * screenCurvature;
    return (paddedCoords + cc * (1.0 + dist) * dist);
}

vec3 applyRasterization(vec2 screenCoords, vec3 texel, vec2 virtualRes, float intensity) {
#if CRT_RASTER_MODE == 0 || CRT_RASTER_MODE == 4
    return texel;
#else
    if (intensity <= 0.0) {
        return texel;
    }
    const float INTENSITY = 0.30;
    const float BRIGHTBOOST = 0.30;
#if CRT_RASTER_MODE == 1
    vec3 pixelHigh = ((1.0 + BRIGHTBOOST) - (0.2 * texel)) * texel;
    vec3 pixelLow  = ((1.0 - INTENSITY) + (0.1 * texel)) * texel;
    vec2 coords = fract(screenCoords * virtualRes) * 2.0 - vec2(1.0);
    float mask = 1.0 - abs(coords.y);
    vec3 rasterizationColor = mix(pixelLow, pixelHigh, mask);
    return mix(texel, rasterizationColor, intensity);
#elif CRT_RASTER_MODE == 2
    vec3 pixelHigh = ((1.0 + BRIGHTBOOST) - (0.2 * texel)) * texel;
    vec3 pixelLow  = ((1.0 - INTENSITY) + (0.1 * texel)) * texel;
    vec2 coords = fract(screenCoords * virtualRes) * 2.0 - vec2(1.0);
    coords = coords * coords;
    float mask = 1.0 - coords.x - coords.y;
    vec3 rasterizationColor = mix(pixelLow, pixelHigh, mask);
    return mix(texel, rasterizationColor, intensity);
#elif CRT_RASTER_MODE == 3
    const float SUBPIXELS = 3.0;
    vec3 offsets = vec3(3.141592654) * vec3(0.5, 0.5 - 2.0 / 3.0, 0.5 - 4.0 / 3.0);
    vec2 omega = vec2(3.141592654) * vec2(2.0) * virtualRes;
    vec2 angle = screenCoords * omega;
    vec3 xfactors = (SUBPIXELS + sin(angle.x + offsets)) / (SUBPIXELS + 1.0);
    vec3 result = texel * xfactors;
    vec3 pixelHigh = ((1.0 + BRIGHTBOOST) - (0.2 * result)) * result;
    vec3 pixelLow  = ((1.0 - INTENSITY) + (0.1 * result)) * result;
    vec2 coords = fract(screenCoords * virtualRes) * 2.0 - vec2(1.0);
    float mask = 1.0 - abs(coords.y);
    vec3 rasterizationColor = mix(pixelLow, pixelHigh, mask);
    return mix(texel, rasterizationColor, intensity);
#else
    return texel;
#endif
#endif
}

float randomPass(vec2 coords){
    return fract(smoothstep(-120.0, 0.0, coords.y - (virtualResolution.y + 120.0) * fract(time * 0.15)));
}

vec3 convertWithChroma(vec3 inColor) {
#if CRT_ORIGINAL_COLORS == 1
    return inColor;
#elif CRT_CHROMA == 1
    float grey = rgb2grey(inColor);
    float denom = max(grey, 0.0001);
    vec3 foregroundColor = mix(fontColor.rgb, inColor * fontColor.rgb / denom, chromaColor);
    return mix(backgroundColor.rgb, foregroundColor, grey);
#else
    return mix(backgroundColor.rgb, fontColor.rgb, rgb2grey(inColor));
#endif
}

void main() {
    vec2 cc = vec2(0.5) - qt_TexCoord0;
    float centerDistance = length(cc);

    vec2 staticCoords = distortCoordinates(qt_TexCoord0);
    vec2 coords = qt_TexCoord0;

    float dst = sin((coords.y + time) * vDistortionFreq);
    coords.x += dst * vDistortionScale;

    vec4 noiseTexel = texture(noiseSource, scaleNoiseSize * coords + vec2(fract(time / 0.051), fract(time / 0.237)));

    vec2 txt_coords = coords + (noiseTexel.ba - vec2(0.5)) * jitterDisplacement * jitter;

    float color = 0.0001;
    color += noiseTexel.a * staticNoise * (1.0 - centerDistance * 1.3);
    color += randomPass(coords * virtualResolution) * glowingLine;

#if CRT_DISPLAY_FRAME == 1
    vec4 frameColor = texture(frameSource, qt_TexCoord0);
    color *= (1.0 - frameColor.a);
#endif

    vec3 txt_color = texture(screenBuffer, txt_coords).rgb;
    float bloomScale = 1.0 + max(bloom, 0.0);
    txt_color *= bloomScale;

#if CRT_BURN_IN == 1
    vec4 txt_blur = texture(burnInSource, staticCoords);
    float blurDecay = clamp((time - burnInLastUpdate) * burnInTime, 0.0, 1.0);
    vec3 burnInColor = 0.65 * (txt_blur.rgb - vec3(blurDecay)) * (1.0 - txt_blur.a);
    txt_color = max(txt_color, burnInColor);
#endif

    txt_color += vec3(color);
    txt_color = applyRasterization(staticCoords, txt_color, virtualResolution, rasterizationIntensity);

    vec3 finalColor = convertWithChroma(txt_color);
    float brightness = mix(1.0, vBrightness, step(0.0, flickering));
    finalColor *= brightness;

#if CRT_MIX == 1
    // Mistura com a fonte em resolução cheia, nas mesmas coordenadas curvas da tela
    // (sem imagem fantasma). Fora da tela e na moldura, o efeito permanece.
    vec2 inside = step(vec2(0.0), staticCoords) - step(vec2(1.0), staticCoords);
    vec2 origCoords = vec2(mix(staticCoords.x, 1.0 - staticCoords.x, uMirror), staticCoords.y);
    vec3 original = texture(originalSource, origCoords).rgb;
    finalColor = mix(finalColor, mix(original, finalColor, effectOpacity), inside.x * inside.y);
#endif

#if CRT_DISPLAY_FRAME == 1
    finalColor = mix(finalColor, frameColor.rgb, frameColor.a);
#endif

    fragColor = vec4(finalColor, 1.0);
}`;

const QUAD_VS = (d) => HEADER(d) + QUAD_VS_BODY;

export const PROGRAMS = {
  copy: (d) => [QUAD_VS(d), HEADER(d) + COPY_FS],
  blur: (d) => [QUAD_VS(d), HEADER(d) + BLUR_FS],
  burnIn: (d) => [QUAD_VS(d), HEADER(d) + BURN_IN_FS],
  frame: (d) => [QUAD_VS(d), HEADER(d) + FRAME_FS],
  static: (d) => [QUAD_VS(d), HEADER(d) + STATIC_FS],
  dynamic: (d) => [HEADER(d) + DYNAMIC_VS_BODY, HEADER(d) + DYNAMIC_FS],
};
