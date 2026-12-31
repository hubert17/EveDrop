# EveDrop

A confusion-free, mobile- and TV-ready fullscreen event countdown **Progressive Web App (PWA)** powered by **petite-vue** and built as a **zero-build static site** for **GitHub Pages**.

## Highlights

- **Confusion-Free Time Guardrails** — DST-safe `Intl.DateTimeFormat` IANA timezone math, unambiguous 12h + 24h display (`12:00:00 AM (Midnight)` vs `12:00:00 PM (Noon)`), **Midnight Date-Rollover trap** detection with 1-click fix, **Noon vs. Midnight** warning, side-by-side timezone comparison, and **3-tier network clock-drift sync** (`time.now` → Cloudflare edge → Host HTTP `Date` header).
- **Facebook Live Stream Delay Offset** — Toggle between **In-Person (`0s`)** and **Facebook Live** (defaults to **`15s` avg delay**, with presets `5s`, `15s`, `20s`, `30s`, and custom `±120s`). Displays an unmistakable **Dual-Clock Preview** (*your screen hits `00:00:00` early so viewers celebrate on time*) and includes **Clean Broadcast Mode** for spotless OBS / screen capture.
- **Local-First Customization (Zero Backend)** — Upload background photos and event logos stored privately in **IndexedDB** (with automatic high-res downscaling for smooth mobile playback), or paste a remote HTTPS image URL. Export/import a single portable `.json` backup (optionally bundling uploaded images) to move setups between desktop and phone.
- **AI Prompt Studio** — Copy-pastable AI background prompt generator that auto-detects your device's screen aspect ratio (plus `16:9`, `9:16`, `4:3`, `1:1`, `21:9` presets), keeps clean negative space for live countdown digits, blocks unwanted AI text/clocks, and builds merge instructions when attaching 1, 2, or 3+ reference photos/logos.
- **5 Built-In Themes & Finale** — Midnight Gold Luxe, Neon Cyberpunk NYE, Swiss High-Contrast, Festive Bokeh Party, and Daylight Minimal. Includes an optional **Standby Curtain**, **`Test Last 15s` Rehearsal Mode**, Canvas fireworks/confetti (`prefers-reduced-motion` aware), and synthesized Web Audio ticks & midnight chime.
- **Offline Fullscreen PWA** — Relative-path `manifest.webmanifest` and Service Worker (`sw.js`) with locally vendored `petite-vue@0.4.1`, `100dvh` + safe-area insets, Screen Wake Lock, Presenter Tap-Lock, and auto-hiding HUD controls.

## Deploy to GitHub Pages

1. Push this repository to `main`.
2. On GitHub, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select **`main`** and **`/ (root)`**, then click **Save**.
4. Open `https://<your-username>.github.io/EveDrop/`.

Zero build step, zero bundler, zero server needed.

## Fullscreen Tips

- **Desktop / TV**: Press **`F`** (or tap **Full**) for fullscreen. Keyboard shortcuts: `S` Settings, `T` Test 15s, `M` Mute/Unmute, `L` Lock, `Space` Reveal from Standby.
- **Android Chrome**: Tap **Install App** (in Settings → Saved) or browser menu → *Add to Home screen*.
- **iPhone / iPad Safari**: Tap **Share → Add to Home Screen** to launch EveDrop in true edge-to-edge fullscreen without browser chrome.

## Facebook Live Delay Guide

Facebook Live usually arrives **10–20 seconds** behind real time (default preset: **`15s`**). When **Facebook Live** mode is active with `+15s`:

- Your screen fires **`00:00:00` at 11:59:45 PM**
- Viewers watching on Facebook Live celebrate right at **12:00:00 AM**

Run a quick **private/unlisted test stream** beforehand and fine-tune the slider if your encoder or network differs. Enable **Clean Broadcast Mode** to hide warning/status pills while capturing.
