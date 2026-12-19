// API programática: usada pela CLI e, depois, pelo servidor MCP.
//
//   const r = await RetroRenderer.open();
//   const { buffer } = await r.render({ input: "foto.jpg", profile: "Deep Blue" });
//   await r.close();
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { findChrome } from "./chrome.js";
import { serveStatic } from "./server.js";

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DIST = resolve(here, "../../../dist");

const IMAGE_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
};
export const OUTPUT_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** Lança erro se o arquivo não existe ou não é uma imagem suportada. */
export function checkImage(path) {
  const type = IMAGE_TYPES[extname(path).toLowerCase()];
  if (!type) throw new Error(`Unsupported image type: ${path} (use ${Object.keys(IMAGE_TYPES).join(", ")})`);
  if (!existsSync(path)) throw new Error(`File not found: ${path}`);
  return type;
}

export async function fileToDataUrl(path) {
  const type = checkImage(path);
  return `data:${type};base64,${(await readFile(path)).toString("base64")}`;
}

export class RetroRenderer {
  /** @param {{ dist?: string, chrome?: string, gpu?: boolean, noSandbox?: boolean }} [opts] */
  static async open(opts = {}) {
    const dist = resolve(opts.dist ?? DEFAULT_DIST);
    if (!existsSync(join(dist, "render.html"))) {
      throw new Error(`render.html not found in ${dist}. Run "npm run build" at the repository root first.`);
    }
    const server = await serveStatic(dist);
    let browser;
    try {
      browser = await puppeteer.launch({
        executablePath: findChrome(opts.chrome),
        headless: true,
        args: [
          "--no-first-run",
          "--no-default-browser-check",
          "--hide-scrollbars",
          "--mute-audio",
          // Só para ambientes onde o sandbox do Chrome não sobe (contêineres, jails). A página só carrega o dist/ local.
          ...(opts.noSandbox ? ["--no-sandbox"] : []),
          // Sem GPU, o WebGL2 roda por software (SwiftShader): mais lento, mas igual em qualquer máquina.
          ...(opts.gpu ? ["--enable-gpu", "--ignore-gpu-blocklist"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]),
        ],
      });
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${server.url}render.html`, { waitUntil: "load" });
      await page.waitForFunction(() => typeof window.retroRender === "function", { timeout: 15000 }).catch(() => {
        throw new Error(`Render page failed to start${errors.length ? `: ${errors.join("; ")}` : ""}`);
      });
      await page.evaluate(() => window.retroReady);
      return new RetroRenderer(browser, page, server);
    } catch (e) {
      if (!opts.noSandbox && /sandbox/i.test(e.message)) {
        e.message = `${e.message.split("\n")[0]}\nChrome's sandbox is unavailable here; retry with --no-sandbox (or RETRO_NO_SANDBOX=1).`;
      }
      await browser?.close();
      await server.close();
      throw e;
    }
  }

  constructor(browser, page, server) {
    this.browser = browser;
    this.page = page;
    this.server = server;
  }

  /** @returns {Promise<{ name: string, group: string }[]>} */
  profiles() {
    return this.page.evaluate(() => window.retroProfiles());
  }

  /**
   * @param {{
   *   input: string,                    caminho da imagem
   *   profile?: string | object,        nome de perfil embutido ou perfil do cool-retro-term
   *   params?: Record<string, number|string>,
   *   output?: { outputSize?: number, virtualLines?: number, effectOpacity?: number, originalColors?: boolean, pixelated?: boolean },
   *   time?: number,
   *   format?: "png" | "jpg" | "jpeg" | "webp",
   *   quality?: number,                 0–1 (jpg/webp)
   * }} req
   */
  async render(req) {
    const format = OUTPUT_TYPES[req.format ?? "png"];
    if (!format) throw new Error(`Unsupported output format: ${req.format}`);
    const image = await fileToDataUrl(req.input);
    const res = await this.page.evaluate((r) => window.retroRender(r), {
      image,
      profile: req.profile,
      params: req.params,
      output: req.output,
      time: req.time,
      format,
      quality: req.quality,
    });
    const buffer = Buffer.from(res.dataUrl.slice(res.dataUrl.indexOf(",") + 1), "base64");
    return { buffer, width: res.width, height: res.height, profile: res.profile };
  }

  async close() {
    await this.browser.close();
    await this.server.close();
  }
}
