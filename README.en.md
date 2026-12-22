# Retro Vibe Art

[Português](README.md) | **English**

CRT monitor effects from [cool-retro-term](https://github.com/Swordfish90/cool-retro-term) applied to **photos, videos, the live camera and games**, with a real-time preview in the browser (WebGL2).

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # builds dist/ (static site); npm run preview to test it
npm run profiles     # regenerates public/profiles/profiles.json
```

Requires a browser with WebGL2 (recent Chrome, Edge or Firefox).

Online: <https://reginaldosnunes.github.io/retro-vibe-art/> · Source code: <https://github.com/reginaldosnunes/retro-vibe-art>

## Usage

- Open or drop a photo, a video or a cool-retro-term `.json` profile. More community-made profiles are available at [Third-Party Themes](https://github.com/Swordfish90/cool-retro-term/wiki/Third-Party-Themes) (also linked in the panel, below the profile).
- Pick a profile and tweak the controls in the side panel.
- The interface is available in **Portuguese** and **English**. It follows the browser language, and you can switch it with **PT | EN** at the bottom of the panel (the choice is saved).
- **Corner logo:** with a video open or a screen capture, a TV station logo shows in the top-right corner, like 90s TV. It is part of the signal, so it gets the scanlines, phosphor color and curvature, and it is included in the exported PNG and video. In the sidebar, below "Open…", you can turn it off or replace it with your own image (a transparent PNG works best). The choice is saved in this browser.
- **Use the camera** applies the effect live to the webcam. You can pick the device, mirror the image and include the microphone in the recording. **Record/Stop** (or the **R** key) saves the video. Microphone audio goes only to the file, never to the speakers.
- **Capture screen** applies the effect to videos from YouTube, Vimeo, Instagram Reels or any other site. Click "Capture screen…" and pick a **tab**, a **window** or the **entire screen** in the browser's picker (check "Share audio" to record the sound). Black bars around the video (vertical video, screen with another aspect ratio) are cropped automatically, which can be turned off with "Crop black bars". The corner logo works here too, and **Record/Stop** (or **R**) saves the result. Works in Chrome, Edge and Firefox on desktop; mobile browsers don't allow capture. The app downloads nothing from the platforms: it only sees what is captured.
  - **Fullscreen video:** open the video in a **separate window** (drag the tab out of the Retro Vibe Art window), put it in fullscreen and capture that window or tab. Then go back to the Retro Vibe Art window; with two monitors it is even more comfortable.
  - **Why not in a tab of the same window:** Chrome takes the other tab out of fullscreen as soon as you go back to Retro Vibe Art, and the capture then shows the whole site page. And if the tab is already being captured when it enters fullscreen, Chrome uses a "fullscreen within the tab": the video only fills the tab's area in the window, not the monitor, and may arrive with black bars on the sides. This is browser behavior and the capturing page cannot change it.
- **Aspect ratio:** in the sidebar, below the sources, pick an aspect ratio (4:3, 16:9, 1:1, 9:16, 2.39:1…) or type a custom one, such as `1.85:1` or `5:4`. The center of the picture is cropped to that ratio, whether it is a photo, video, camera, screen capture or game, and the result applies to the exported PNG and video too. "Original" keeps the media's ratio. On a screen capture, choosing a ratio turns off the automatic black bar crop.
- **Play (NES)** runs an NES emulator ([jsnes](https://github.com/bfirsh/jsnes)) as a live source. All effects, the opacity, PNG export and recording (with the game sound) work on it. Open a `.nes` ROM with the button, with "Open…" or by dropping the file. Virtual lines are set to 240, one per console line, and the image is output in 4:3. When you turn it off, the previous value comes back.
  - The keyboard goes to the game only while the screen is focused (click it): **arrows** D-pad, **X** A, **Z** B, **Enter** Start, **Shift** Select. **Esc** gives the keyboard back to the app. **Space** pauses, **R** records and **F** toggles fullscreen.
  - Gamepads (standard layout) work out of the box: the NES A button is the right face button and B is the bottom one, as in RetroArch.
  - No games are included: use your own ROMs. The file is read locally and is not sent anywhere.
- The panel opens and collapses with the button at the top or with **Ctrl+B**. When collapsed it shows only the group icons, and clicking an icon reopens the panel at that group. The state is saved.
- **Effect opacity** (below the profile) blends the effect with the full-resolution original image. At 0, only the geometry remains (curvature and frame). It applies to the preview, PNG and video, and is not stored in the saved profile.
- **Mouse wheel over the preview** switches the profile: down goes to the next one, up to the previous one, and the profile name shows on screen. Two-finger scrolling on a touchpad works too. Ctrl+wheel is still the browser zoom.
- **On touch (phone/tablet):** swiping the preview sideways switches the profile (left goes to the next one). Swiping up or down adjusts the effect opacity. Touches at the edges are ignored.
- **Original** (hold) shows the image without the effect. **F** or a double click enters fullscreen. **Space** plays/pauses.
- **Save PNG** exports the current frame at the output resolution.
- **Export video** records the whole video with audio (MP4 or WebM, depending on the browser). For a photo, it records a 6 s animated loop.
- **Save** (profile) downloads a cool-retro-term compatible JSON.
- Imported profiles (opened, dropped or saved) are kept in this browser's `localStorage`, in the **Imported** group. The **⋯** menu next to Save deletes the selected imported profile (with **Undo**), exports all of them into a single `.json` and imports profiles. Use it to back up or move your collection to another browser.

## Command line (CLI)

Applies the effects to images without opening the interface. The CLI drives a headless Chrome that runs **the app's own WebGL2 pipeline** through a minimal page (`render.html`), so the output matches the site exactly. It needs Chrome or Chromium installed (or `CHROME_PATH`) and the app build.

```bash
npm install && npm run build
npm run cli -- profiles                                   # lists the 27 profiles
npm run cli -- render photo.jpg -p "Deep Blue" -o photo-crt.png
npm run cli -- render shots/*.png -p "Monochrome Green" -p "Default Amber" -o out/
npm run cli -- render photo.jpg -p all -s 720 -f webp -o gallery/
npm run cli -- --help                                     # every option
```

- `-p` takes a built-in profile (repeatable; `all` uses every one). `--profile-file` takes a cool-retro-term `.json`.
- `--size`, `--lines`, `--opacity`, `--original-colors`, `--pixelated` and `--set key=value` match the panel controls.
- `--time` pins the noise and flicker instant, so the same command always produces the same image.
- Without a GPU, WebGL runs in software (SwiftShader), at about 1 s per 1080p image. `--gpu` uses the graphics card.
- In containers where Chrome's sandbox can't start, use `--no-sandbox` (or `RETRO_NO_SANDBOX=1`).

## Structure

Vite + React + TypeScript, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com) components (new-york style, configured in `components.json`).

| Path | What it is |
|---|---|
| `src/lib/crt/shaders.js` | `terminal_static`, `terminal_dynamic`, `terminal_frame` and `burn_in` shaders ported from GLSL 440 (Qt RHI) to GLSL ES 3.00 |
| `src/lib/crt/renderer.js` | WebGL2 pipeline: virtual screen → burn-in / bloom → static → dynamic (+ frame) |
| `src/lib/crt/settings.js` | Profiles and formulas from `ApplicationSettings.qml` / `ShaderTerminal.qml` → uniforms |
| `src/engine/engine.ts` | UI-less core: media, render loop, export, fullscreen. The UI subscribes to its state via `useSyncExternalStore` |
| `src/engine/controls.ts` | Panel control definitions (data) |
| `src/i18n/` | Translations: `pt.ts` (reference), `en.ts` (typed from the Portuguese keys: a missing key breaks the build) and `t()` / `useLang()` |
| `src/emulators/` | Emulators behind a common interface (`EmulatorAdapter` in `types.ts`). `jsnes-adapter.ts` runs the NES. To try another library, add a new adapter in `index.ts` |
| `src/components/` | Interface: `app-sidebar`, `preview-toolbar`, `preview`, `status-bar`, `control-row` |
| `src/components/ui/` | shadcn components (sidebar, slider, select, dialog…) |
| `public/assets/allNoise512.png` | cool-retro-term's original noise texture |
| `public/profiles/profiles.json` | Profiles generated by `scripts/build-profiles.mjs` (14 QML presets + 13 community ones, from `cool-retro-term-profiles/*.json`) |
| `render.html` + `src/render/main.ts` | UI-less render page used by the CLI (`window.retroRender`) |
| `packages/cli/` | `retro-vibe-art` CLI (its own npm workspace, with `puppeteer-core`). Not part of the site bundle |

To add shadcn components: `npx shadcn@latest add <component>`.

### Deployment (GitHub Pages)

The `.github/workflows/deploy.yml` workflow builds the app and publishes the `dist/` folder on every push to `main` (or manually, from the Actions tab). To enable it, once: **Settings → Pages → Source: GitHub Actions**. Vite's `base: "./"` keeps paths relative, so the same build works under `/retro-vibe-art/`, at the root or on a custom domain.

### Differences from the terminal

- **Virtual lines**: in the terminal, the "virtual resolution" is the character grid. Here the photo or video is resampled to N lines, which sets the density of the scanlines and pixels.
- **Original colors**: skips the conversion to the phosphor color (`convertWithChroma`).
- Quantities measured in "window pixels" (RGB shift, noise grain, frame radius) are computed as if the output were a 1024 px window. This way, the preview and the export look the same at any resolution.
- Bloom uses a separable Gaussian blur instead of Qt's `FastBlur`.
- Old profiles (`rbgShift`, `frameName`) are converted automatically.

### Limitations

The camera only works on `https://` or `localhost`. To use it from a phone on the local network, serve over HTTPS. The browser cannot create a "virtual webcam". To use the effect in video calls, capture the window with OBS and use its virtual camera.

The emulator is designed for desktop (keyboard or gamepad). There are no on-screen controls for phones yet, and no save states. jsnes supports the most common mappers. Games with rare mappers may fail to open or show glitches.

Video export uses `MediaRecorder` in real time. If the GPU can't render the chosen resolution at the video frame rate, frames are dropped. In that case, lower the output resolution.

## License

The shaders and the noise texture come from cool-retro-term (© Filippo Scognamiglio, GPL-3.0-or-later). Therefore, this project is also GPL-3.0-or-later (full text in [`LICENSE`](LICENSE)). The interface links to this source code and credits the original project.

The tagline uses the [VT323](https://fonts.google.com/specimen/VT323) font (© The VT323 Project Authors, SIL Open Font License 1.1), bundled via `@fontsource/vt323`.

The NES emulator uses [jsnes](https://github.com/bfirsh/jsnes) (© Ben Firshman and contributors, Apache-2.0, compatible with GPL-3.0), loaded only when used.
