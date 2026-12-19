import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { parseArgs } from "node:util";
import { OUTPUT_TYPES, RetroRenderer, checkImage } from "./index.js";

const HELP = `retro-vibe-art — cool-retro-term CRT effects for images

Usage:
  retro-vibe-art render <image...> [options]
  retro-vibe-art profiles [--json]

Render options:
  -p, --profile <name>     built-in profile (repeatable; "all" = every profile). Default: Default Amber
      --profile-file <f>   cool-retro-term profile JSON (repeatable)
  -o, --out <path>         output folder, or a file name for a single image + profile. Default: .
  -f, --format <fmt>       png | jpg | webp (default: png, or the --out extension)
  -q, --quality <0-1>      jpg/webp quality (default: 0.92)
  -s, --size <px>          shorter side of the output; 0 = original size (default: 1080)
  -l, --lines <n>          virtual lines, i.e. content resolution (default: 360)
      --opacity <0-1>      effect opacity; 0 keeps the original image inside the CRT (default: 1)
      --original-colors    keep the image colors instead of the phosphor color
      --pixelated          sample the virtual screen with hard pixels
  -t, --time <sec>         time for noise/flicker/jitter; same time = same image (default: 0)
      --set <key=value>    override a profile setting, e.g. --set bloom=0.8 (repeatable)

General:
      --chrome <path>      Chrome/Chromium executable (or CHROME_PATH)
      --no-sandbox         launch Chrome without its sandbox (containers; or RETRO_NO_SANDBOX=1)
      --gpu                use the GPU instead of software WebGL (faster, may differ slightly)
      --dist <dir>         built app folder containing render.html (default: repo dist/)
  -h, --help               show this help

Examples:
  retro-vibe-art render photo.jpg -p "Deep Blue" -o photo-crt.png
  retro-vibe-art render shots/*.png -p "Monochrome Green" -p "Default Amber" -o out/
  retro-vibe-art render photo.jpg -p all -s 720 -f webp -o gallery/
`;

const slug = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

function number(name, v, min, max) {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`--${name} must be a number between ${min} and ${max}`);
  return n;
}

function parseSets(list = []) {
  const params = {};
  for (const item of list) {
    const m = /^([A-Za-z]+)=(.+)$/.exec(item);
    if (!m) throw new Error(`--set expects key=value, got "${item}"`);
    params[m[1]] = /^#/.test(m[2]) ? m[2] : Number(m[2]);
  }
  return params;
}

export async function main(argv) {
  const { values: o, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      profile: { type: "string", short: "p", multiple: true },
      "profile-file": { type: "string", multiple: true },
      out: { type: "string", short: "o" },
      format: { type: "string", short: "f" },
      quality: { type: "string", short: "q" },
      size: { type: "string", short: "s" },
      lines: { type: "string", short: "l" },
      opacity: { type: "string" },
      "original-colors": { type: "boolean" },
      pixelated: { type: "boolean" },
      time: { type: "string", short: "t" },
      set: { type: "string", multiple: true },
      chrome: { type: "string" },
      gpu: { type: "boolean" },
      "no-sandbox": { type: "boolean" },
      dist: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [command, ...inputs] = positionals;
  if (o.help || !command) {
    console.log(HELP);
    return command || o.help ? 0 : 1;
  }
  if (command !== "render" && command !== "profiles") throw new Error(`Unknown command "${command}". See --help.`);
  if (command === "render" && inputs.length === 0) throw new Error("No input image. See --help.");
  inputs.forEach(checkImage);

  // Valida tudo antes de abrir o Chrome.
  const outExt = o.out ? extname(o.out).slice(1).toLowerCase() : "";
  const format = (o.format ?? (OUTPUT_TYPES[outExt] ? outExt : "png")).toLowerCase();
  if (!OUTPUT_TYPES[format]) throw new Error(`--format must be one of: ${Object.keys(OUTPUT_TYPES).join(", ")}`);
  const output = {
    outputSize: number("size", o.size, 0, 4096),
    virtualLines: number("lines", o.lines, 16, 4096),
    effectOpacity: number("opacity", o.opacity, 0, 1),
    originalColors: o["original-colors"] || undefined,
    pixelated: o.pixelated || undefined,
  };
  const quality = number("quality", o.quality, 0, 1) ?? 0.92;
  const time = number("time", o.time, 0, 1e6) ?? 0;
  const params = parseSets(o.set);
  const fileProfiles = await Promise.all(
    (o["profile-file"] ?? []).map(async (f) => {
      const json = JSON.parse(await readFile(f, "utf8"));
      return { name: json.name ?? basename(f, extname(f)), ...json };
    }),
  );

  const renderer = await RetroRenderer.open({ dist: o.dist, chrome: o.chrome, gpu: o.gpu,
    noSandbox: o["no-sandbox"] || process.env.RETRO_NO_SANDBOX === "1",
  });
  try {
    const available = await renderer.profiles();
    if (command === "profiles") {
      if (o.json) console.log(JSON.stringify(available, null, 2));
      else for (const p of available) console.log(`${p.name.padEnd(28)} ${p.group}`);
      return 0;
    }

    let names = o.profile ?? [];
    if (names.some((n) => n.toLowerCase() === "all")) names = available.map((p) => p.name);
    const profiles = [...names, ...fileProfiles];
    if (profiles.length === 0) profiles.push(available[0].name);

    const single = inputs.length === 1 && profiles.length === 1 && OUTPUT_TYPES[outExt];
    const outDir = single ? dirname(o.out) : (o.out ?? ".");
    await mkdir(outDir, { recursive: true });

    for (const input of inputs) {
      for (const profile of profiles) {
        const started = performance.now();
        const res = await renderer.render({ input, profile, params, output, time, format, quality });
        const file = single
          ? o.out
          : join(outDir, `${basename(input, extname(input))}-${slug(res.profile)}.${format === "jpeg" ? "jpg" : format}`);
        await writeFile(file, res.buffer);
        const ms = Math.round(performance.now() - started);
        console.log(`${file}  ${res.width}×${res.height}  ${res.profile}  ${ms} ms`);
      }
    }
    return 0;
  } finally {
    await renderer.close();
  }
}
