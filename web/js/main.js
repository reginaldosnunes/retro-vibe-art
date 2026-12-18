import { CRTRenderer } from "./renderer.js";
import {
  PROFILE_DEFAULTS, OUTPUT_DEFAULTS, normalizeProfile, toCrtProfile, computeState,
} from "./settings.js";

const $ = (id) => document.getElementById(id);
const canvas = $("canvas");
const IMPORTED_KEY = "retrovibe.importedProfiles";
const PREFS_KEY = "retrovibe.prefs";

// Preferências de visualização (não fazem parte do perfil), lembradas entre sessões.
const PREF_DEFAULTS = {
  fullscreenRes: "screen", // "screen" = resolução nativa da tela | "output" = resolução de saída
  loop: true,
};
const PREF_KEYS = Object.keys(PREF_DEFAULTS);

function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return Object.fromEntries(PREF_KEYS.map((k) => [k, saved[k] ?? PREF_DEFAULTS[k]]));
  } catch {
    return { ...PREF_DEFAULTS };
  }
}

function savePrefs() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(Object.fromEntries(PREF_KEYS.map((k) => [k, app.output[k]]))));
}

// ------------------------------------------------------------------ estado
const app = {
  profiles: [],
  profileId: null,
  params: { ...PROFILE_DEFAULTS },
  output: { ...OUTPUT_DEFAULTS, ...loadPrefs() },
  source: null,          // { kind: 'image'|'video', el, w, h, name }
  dirty: true,
  lastTime: -1,
  comparing: false,
  exporting: false,
  pauseClock: { wall: 0, media: 0 },
};

let renderer;
try {
  renderer = new CRTRenderer(canvas);
} catch (e) {
  setStatus(e.message, true);
  throw e;
}

// ------------------------------------------------------------------ controles
const RASTER_OPTIONS = [["0", "Nenhuma"], ["1", "Scanlines"], ["2", "Pixel"], ["3", "Subpixel"], ["4", "Moderna"]];
const CONTROL_GROUPS = [
  ["Cor", true, [
    { key: "fontColor", label: "Fósforo", type: "color" },
    { key: "backgroundColor", label: "Fundo", type: "color" },
    { key: "saturationColor", label: "Saturação" },
    { key: "chromaColor", label: "Chroma" },
    { key: "contrast", label: "Contraste" },
    { key: "brightness", label: "Brilho" },
    { key: "originalColors", label: "Cores originais", type: "check", out: true },
  ]],
  ["Tela", true, [
    { key: "rasterization", label: "Rasterização", type: "select", options: RASTER_OPTIONS, int: true },
    { key: "virtualLines", label: "Linhas virtuais", min: 120, max: 1440, step: 10, out: true, int: true },
    { key: "pixelated", label: "Pixelado", type: "check", out: true },
    { key: "screenCurvature", label: "Curvatura" },
    { key: "bloom", label: "Bloom" },
    { key: "rgbShift", label: "Aberração RGB" },
    { key: "burnIn", label: "Burn-in" },
    { key: "ambientLight", label: "Luz ambiente" },
  ]],
  ["Ruído e instabilidade", true, [
    { key: "staticNoise", label: "Ruído estático" },
    { key: "jitter", label: "Jitter" },
    { key: "flickering", label: "Flicker" },
    { key: "horizontalSync", label: "Sync horizontal" },
    { key: "glowingLine", label: "Linha de varredura" },
  ]],
  ["Moldura", false, [
    { key: "frameSize", label: "Tamanho" },
    { key: "screenRadius", label: "Raio da tela" },
    { key: "frameColor", label: "Cor", type: "color" },
    { key: "frameShininess", label: "Brilho" },
  ]],
  ["Saída", false, [
    { key: "outputSize", label: "Resolução", type: "select", out: true, int: true,
      options: [["720", "720p"], ["1080", "1080p"], ["1440", "1440p"], ["2160", "2160p"], ["0", "Original"]] },
    { key: "effectsFps", label: "Taxa dos efeitos", type: "select", out: true, int: true,
      options: [["20", "20 Hz (como no app)"], ["30", "30 Hz"], ["60", "60 Hz"]] },
    { key: "fullscreenRes", label: "Tela cheia", type: "select", out: true,
      options: [["screen", "Resolução da tela"], ["output", "Resolução de saída"]] },
  ]],
];

const inputs = new Map();

function buildControls() {
  const root = $("controls");
  for (const [title, open, items] of CONTROL_GROUPS) {
    const det = document.createElement("details");
    det.open = open;
    det.innerHTML = `<summary>${title}</summary>`;
    for (const c of items) {
      const row = document.createElement("div");
      row.className = "row";
      const id = "ctl-" + c.key;
      row.innerHTML = `<label for="${id}">${c.label}</label>`;
      let input;
      if (c.type === "select") {
        input = document.createElement("select");
        for (const [v, l] of c.options) input.add(new Option(l, v));
      } else {
        input = document.createElement("input");
        input.type = c.type === "color" ? "color" : c.type === "check" ? "checkbox" : "range";
        if (input.type === "range") {
          input.min = c.min ?? 0;
          input.max = c.max ?? 1;
          input.step = c.step ?? 0.01;
        }
      }
      input.id = id;
      row.appendChild(input);
      let output = null;
      if (input.type === "range") {
        output = document.createElement("output");
        row.appendChild(output);
      } else if (input.type === "checkbox") {
        row.appendChild(document.createElement("span"));
      }
      const onChange = () => {
        let v = input.type === "checkbox" ? input.checked : input.value;
        if (input.type === "range" || c.int) v = Number(v);
        (c.out ? app.output : app.params)[c.key] = v;
        if (output) output.value = formatValue(v, c);
        if (c.key === "outputSize" || c.key === "fullscreenRes") resizeOutput();
        if (PREF_KEYS.includes(c.key)) savePrefs();
        if (c.key === "burnIn") renderer.resetBurnIn();
        app.dirty = true;
      };
      input.addEventListener("input", onChange);
      inputs.set(c.key, { input, output, c });
      det.appendChild(row);
    }
    root.appendChild(det);
  }
}

const formatValue = (v, c) => (c.int ? String(v) : Number(v).toFixed(2));

function syncControls() {
  for (const { input, output, c } of inputs.values()) {
    const v = (c.out ? app.output : app.params)[c.key];
    if (input.type === "checkbox") input.checked = !!v;
    else input.value = String(v);
    if (output) output.value = formatValue(v, c);
  }
}

// ------------------------------------------------------------------ perfis
async function loadProfiles() {
  const builtin = await (await fetch("profiles/profiles.json")).json();
  let imported = [];
  try {
    imported = JSON.parse(localStorage.getItem(IMPORTED_KEY) || "[]");
  } catch { /* ignora */ }
  app.profiles = [...builtin, ...imported];
  fillProfileSelect();
}

function fillProfileSelect() {
  const sel = $("profileSelect");
  sel.innerHTML = "";
  const groups = new Map();
  for (const p of app.profiles) {
    if (!groups.has(p.group)) {
      const og = document.createElement("optgroup");
      og.label = p.group;
      groups.set(p.group, og);
      sel.appendChild(og);
    }
    groups.get(p.group).appendChild(new Option(p.name, p.id));
  }
  if (app.profileId) sel.value = app.profileId;
}

function selectProfile(id) {
  const p = app.profiles.find((x) => x.id === id) || app.profiles[0];
  app.profileId = p.id;
  app.params = normalizeProfile(p.profile);
  $("profileSelect").value = p.id;
  syncControls();
  renderer.resetBurnIn();
  app.dirty = true;
}

function importProfiles(data, fileName) {
  const list = Array.isArray(data) ? data : [data];
  const imported = JSON.parse(localStorage.getItem(IMPORTED_KEY) || "[]");
  let lastId = null;
  for (const raw of list) {
    const obj = raw.profile && typeof raw.profile === "object" ? raw.profile : raw;
    if (typeof obj !== "object" || !obj) continue;
    const name = raw.name || obj.name || fileName.replace(/\.json$/i, "");
    const entry = { id: "imported:" + name, name, group: "Importados", profile: obj };
    const i = imported.findIndex((x) => x.id === entry.id);
    if (i >= 0) imported[i] = entry; else imported.push(entry);
    lastId = entry.id;
  }
  if (!lastId) throw new Error("Nenhum perfil válido em " + fileName);
  localStorage.setItem(IMPORTED_KEY, JSON.stringify(imported));
  app.profiles = app.profiles.filter((p) => p.group !== "Importados").concat(imported);
  fillProfileSelect();
  selectProfile(lastId);
  setStatus(`Perfil importado: ${list.length > 1 ? list.length + " perfis" : lastId.slice(9)}`);
}

// ------------------------------------------------------------------ fontes
function makeTestPattern() {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 720;
  const g = c.getContext("2d");
  const bars = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
  bars.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect((i * c.width) / 7, 0, c.width / 7 + 1, c.height * 0.62);
  });
  const grad = g.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, "#000");
  grad.addColorStop(1, "#fff");
  g.fillStyle = grad;
  g.fillRect(0, c.height * 0.62, c.width, c.height * 0.12);
  g.fillStyle = "#111";
  g.fillRect(0, c.height * 0.74, c.width, c.height * 0.26);
  g.fillStyle = "#fff";
  g.font = "bold 84px monospace";
  g.textAlign = "center";
  g.fillText("RETRO VIBE", c.width / 2, c.height * 0.9);
  g.strokeStyle = "#fff";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(c.width / 2, c.height * 0.31, 150, 0, Math.PI * 2);
  g.stroke();
  return { kind: "image", el: c, w: c.width, h: c.height, name: "padrao-de-teste" };
}

// Libera tudo que a mídia anterior ocupava (URL blob, decodificador de vídeo, áudio).
function releaseSource(src) {
  if (!src) return;
  if (src.kind === "video") {
    src.el.pause();
    src.el.removeAttribute("src");
    src.el.load();
    src.audio?.ctx.close();
  } else if (src.kind === "image") {
    src.el.removeAttribute("src");
  }
  if (src.url) URL.revokeObjectURL(src.url);
}

function setSource(src) {
  releaseSource(app.source);
  app.source = src;
  const isVideo = src.kind === "video";
  for (const id of ["playBtn", "seek", "loopBtn"]) $(id).disabled = !isVideo;
  if (isVideo) src.el.loop = app.output.loop;
  updatePlayButton();
  $("timeLabel").textContent = isVideo ? fmtTime(0) + " / " + fmtTime(src.el.duration) : "--:--";
  $("exportVideo").textContent = isVideo ? "Exportar vídeo" : "Exportar loop (6s)";
  resizeOutput();
  renderer.uploadSource(src.el);
  renderer.resetBurnIn();
  app.dirty = true;
}

function resizeOutput() {
  if (!app.source) return;
  const { w, h } = app.source;
  const target = app.output.outputSize;
  let scale = target > 0 ? target / Math.min(w, h) : 1;
  if (isFullscreen() && app.output.fullscreenRes === "screen" && !app.exporting) {
    // Cabe na tela em pixels físicos: scanlines/pixels nítidos, sem reescala do navegador.
    const dpr = window.devicePixelRatio || 1;
    scale = Math.min((window.innerWidth * dpr) / w, (window.innerHeight * dpr) / h);
  }
  scale = Math.min(scale, 4096 / Math.max(w, h));
  const even = (v) => Math.max(2, Math.round(v / 2) * 2);
  renderer.setSize(even(w * scale), even(h * scale));
  app.dirty = true;
}

async function openFile(file) {
  const name = file.name.replace(/\.[^.]+$/, "");
  if (/\.json$/i.test(file.name) || file.type === "application/json") {
    importProfiles(JSON.parse(await file.text()), file.name);
    return;
  }
  const isVideo = file.type.startsWith("video/");
  if (!isVideo && !file.type.startsWith("image/")) {
    throw new Error("Tipo de arquivo não suportado: " + (file.type || file.name));
  }
  const url = URL.createObjectURL(file);
  try {
    if (isVideo) {
      const v = document.createElement("video");
      v.src = url;
      v.loop = app.output.loop;
      v.playsInline = true;
      v.preload = "auto";
      await new Promise((ok, fail) => {
        v.addEventListener("loadeddata", ok, { once: true });
        v.addEventListener("error", () => fail(new Error("Não foi possível abrir o vídeo (codec não suportado?)")), { once: true });
      });
      watchVideoFrames(v);
      setSource({ kind: "video", el: v, url, w: v.videoWidth, h: v.videoHeight, name });
      setStatus(`${file.name} — ${v.videoWidth}×${v.videoHeight}, ${fmtTime(v.duration)}`);
    } else {
      const img = new Image();
      img.src = url;
      await img.decode();
      setSource({ kind: "image", el: img, url, w: img.naturalWidth, h: img.naturalHeight, name });
      setStatus(`${file.name} — ${img.naturalWidth}×${img.naturalHeight}`);
    }
  } catch (e) {
    URL.revokeObjectURL(url); // arquivo inválido: não deixa a URL presa na memória
    throw e;
  }
}

let videoFrameReady = false;
function watchVideoFrames(v) {
  if ("requestVideoFrameCallback" in v) {
    const cb = () => {
      videoFrameReady = true;
      v.requestVideoFrameCallback(cb);
    };
    v.requestVideoFrameCallback(cb);
  } else {
    v.addEventListener("timeupdate", () => (videoFrameReady = true));
  }
  for (const ev of ["play", "pause", "ended"]) v.addEventListener(ev, updatePlayButton);
  v.addEventListener("seeked", () => {
    videoFrameReady = true;
    renderer.resetBurnIn();
  });
}

// ------------------------------------------------------------------ loop
function currentTime() {
  const s = app.source;
  const wall = performance.now() / 1000;
  const animate = $("animate").checked || app.exporting;
  if (s?.kind === "video") {
    if (!s.el.paused) {
      app.pauseClock = { wall, media: s.el.currentTime };
      return s.el.currentTime;
    }
    return animate ? s.el.currentTime + (wall - app.pauseClock.wall) : s.el.currentTime;
  }
  if (!animate) return app.lastTime >= 0 ? app.lastTime : 0;
  return wall;
}

function tick() {
  requestAnimationFrame(tick);
  renderFrame(false);
}

function renderFrame(force) {
  const s = app.source;
  if (!s) return;

  let newFrame = false;
  if (s.kind === "video" && videoFrameReady && s.el.readyState >= 2) {
    renderer.uploadSource(s.el);
    videoFrameReady = false;
    newFrame = true;
    updateTimeline();
  }

  const fps = app.output.effectsFps;
  const t = Math.floor(currentTime() * fps) / fps;
  if (!force && !newFrame && !app.dirty && t === app.lastTime) return;
  app.lastTime = t;
  app.dirty = false;

  if (app.comparing) {
    renderer.renderOriginal();
    return;
  }
  try {
    const state = computeState(app.params, app.output, canvas.width, canvas.height);
    renderer.render(state, t, newFrame);
  } catch (e) {
    console.error(e);
    setStatus(e.message, true);
  }
}

function updateTimeline() {
  const v = app.source.el;
  if (!v.duration) return;
  $("seek").value = v.currentTime / v.duration;
  $("timeLabel").textContent = fmtTime(v.currentTime) + " / " + fmtTime(v.duration);
}

// ------------------------------------------------------------------ exportação
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
const exportName = (ext) => {
  const prof = app.profiles.find((p) => p.id === app.profileId)?.name || "custom";
  return `${slug(app.source.name)}-${slug(prof)}.${ext}`;
};

function exportPng() {
  if (!app.source) return;
  renderFrame(true);
  canvas.toBlob((b) => {
    download(b, exportName("png"));
    setStatus(`PNG salvo (${canvas.width}×${canvas.height})`);
  }, "image/png");
}

function pickMime() {
  const candidates = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function audioTrackFor(src) {
  if (!src.audio) {
    const ctx = new AudioContext();
    const node = ctx.createMediaElementSource(src.el);
    const dest = ctx.createMediaStreamDestination();
    node.connect(dest);
    node.connect(ctx.destination);
    src.audio = { ctx, dest };
  }
  src.audio.ctx.resume();
  return src.audio.dest.stream.getAudioTracks();
}

async function exportVideo() {
  const src = app.source;
  if (!src || app.exporting) return;
  if (typeof MediaRecorder === "undefined") return setStatus("MediaRecorder não suportado neste navegador.", true);

  const mimeType = pickMime();
  const fps = 30;
  const stream = canvas.captureStream(fps);
  if (src.kind === "video") audioTrackFor(src).forEach((t) => stream.addTrack(t));

  const pixels = canvas.width * canvas.height;
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: Math.round(pixels * fps * 0.25) });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((ok) => (rec.onstop = ok));

  app.exporting = true;
  setExportingUi(true);
  let progressTimer;
  try {
    if (src.kind === "video") {
      const v = src.el;
      v.pause();
      v.loop = false;
      v.currentTime = 0;
      await new Promise((ok) => v.addEventListener("seeked", ok, { once: true }));
      renderer.resetBurnIn();
      rec.start(250);
      await v.play();
      progressTimer = setInterval(() => setStatus(`Gravando… ${Math.round((v.currentTime / v.duration) * 100)}% (mantenha esta aba visível)`), 500);
      await new Promise((ok) => v.addEventListener("ended", ok, { once: true }));
    } else {
      const seconds = 6;
      const t0 = performance.now();
      rec.start(250);
      progressTimer = setInterval(() => setStatus(`Gravando loop… ${Math.min(100, Math.round((performance.now() - t0) / (seconds * 10)))}%`), 300);
      await new Promise((ok) => setTimeout(ok, seconds * 1000));
    }
    rec.stop();
    await done;
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";
    download(new Blob(chunks, { type: mimeType.split(";")[0] || "video/webm" }), exportName(ext));
    setStatus(`Vídeo exportado (${ext.toUpperCase()}, ${canvas.width}×${canvas.height})`);
  } catch (e) {
    console.error(e);
    setStatus("Falha na exportação: " + e.message, true);
    if (rec.state !== "inactive") rec.stop();
  } finally {
    clearInterval(progressTimer);
    stream.getVideoTracks().forEach((t) => t.stop());
    if (src.kind === "video") {
      src.el.loop = app.output.loop;
    }
    app.exporting = false;
    setExportingUi(false);
  }
}

function setExportingUi(on) {
  const isVideo = app.source?.kind === "video";
  for (const id of ["exportVideo", "exportPng", "fileInput", "profileSelect", "fullscreenBtn", "ctl-outputSize", "ctl-fullscreenRes"]) $(id).disabled = on;
  for (const id of ["playBtn", "seek", "loopBtn"]) $(id).disabled = on || !isVideo;
}

function saveProfile() {
  const current = app.profiles.find((p) => p.id === app.profileId)?.name || "Perfil";
  const name = prompt("Nome do perfil:", current + " (retro-vibe)");
  if (!name) return;
  const data = toCrtProfile(app.params, name);
  download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), slug(name) + ".json");
  importProfiles(data, name + ".json");
}

// ------------------------------------------------------------------ tela cheia / vídeo
const isFullscreen = () => document.fullscreenElement === $("preview");

function toggleFullscreen() {
  if (app.exporting) return;
  if (isFullscreen()) document.exitFullscreen();
  else $("preview").requestFullscreen().catch((e) => setStatus("Tela cheia indisponível: " + e.message, true));
}

// Esconde o cursor após 2,5 s parado em tela cheia.
let idleTimer;
function nudgeCursor() {
  const preview = $("preview");
  preview.classList.remove("idle");
  clearTimeout(idleTimer);
  if (isFullscreen()) idleTimer = setTimeout(() => preview.classList.add("idle"), 2500);
}

function updatePlayButton() {
  const v = app.source?.kind === "video" ? app.source.el : null;
  $("playBtn").textContent = v && !v.paused ? "❚❚" : "▶";
  $("loopBtn").setAttribute("aria-pressed", String(app.output.loop));
}

// ------------------------------------------------------------------ util / UI
function fmtTime(s) {
  if (!Number.isFinite(s)) return "--:--";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

function setStatus(msg, error = false) {
  const el = $("status");
  el.textContent = msg;
  el.classList.toggle("error", error);
}

async function handleFiles(files) {
  for (const f of files) {
    try {
      await openFile(f);
    } catch (e) {
      console.error(e);
      setStatus(e.message, true);
    }
  }
}

function bindUi() {
  $("fileInput").addEventListener("change", (e) => handleFiles([...e.target.files]).then(() => (e.target.value = "")));
  $("profileSelect").addEventListener("change", (e) => selectProfile(e.target.value));
  $("resetProfile").addEventListener("click", () => selectProfile(app.profileId));
  $("saveProfile").addEventListener("click", saveProfile);
  $("exportPng").addEventListener("click", exportPng);
  $("exportVideo").addEventListener("click", exportVideo);
  $("animate").addEventListener("change", () => (app.dirty = true));

  $("playBtn").addEventListener("click", () => {
    const v = app.source?.el;
    if (!v || app.source.kind !== "video") return;
    if (v.paused) v.play(); else v.pause();
  });
  $("loopBtn").addEventListener("click", () => {
    app.output.loop = !app.output.loop;
    if (app.source?.kind === "video") app.source.el.loop = app.output.loop;
    updatePlayButton();
    savePrefs();
  });
  $("fullscreenBtn").addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    $("fullscreenBtn").setAttribute("aria-pressed", String(isFullscreen()));
    resizeOutput();
    nudgeCursor();
  });
  window.addEventListener("resize", () => isFullscreen() && resizeOutput());
  $("preview").addEventListener("pointermove", nudgeCursor);
  $("preview").addEventListener("dblclick", toggleFullscreen);
  $("seek").addEventListener("input", (e) => {
    const v = app.source?.el;
    if (v?.duration) v.currentTime = Number(e.target.value) * v.duration;
  });

  const cmp = $("compareBtn");
  const setCompare = (on) => { app.comparing = on; app.dirty = true; };
  cmp.addEventListener("pointerdown", () => setCompare(true));
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) cmp.addEventListener(ev, () => setCompare(false));

  const preview = $("preview");
  preview.addEventListener("dragover", (e) => { e.preventDefault(); preview.classList.add("dragging"); });
  preview.addEventListener("dragleave", () => preview.classList.remove("dragging"));
  preview.addEventListener("drop", (e) => {
    e.preventDefault();
    preview.classList.remove("dragging");
    handleFiles([...e.dataTransfer.files]);
  });
  document.body.addEventListener("dragover", (e) => e.preventDefault());
  document.body.addEventListener("drop", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    const typing = e.target.matches?.("input[type=text], input[type=number], textarea, select");
    if (e.code === "KeyF" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      toggleFullscreen();
    }
    if (e.code === "Space" && (e.target === document.body || isFullscreen())) {
      e.preventDefault();
      $("playBtn").click();
    }
  });
}

// ------------------------------------------------------------------ início
(async () => {
  buildControls();
  bindUi();
  await renderer.loadNoise("assets/allNoise512.png");
  await loadProfiles();
  selectProfile(app.profiles[0].id);
  setSource(makeTestPattern());
  setStatus("Abra uma foto ou vídeo para começar.");
  requestAnimationFrame(tick);
})().catch((e) => {
  console.error(e);
  setStatus(e.message, true);
});
