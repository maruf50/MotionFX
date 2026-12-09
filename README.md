# MotionFX Studio 🎬✨

A browser-based motion graphics editor for product videos, logo reveals and UI animations. **Describe a scene in plain words and AI builds it for you**, or animate it by hand on a full keyframe timeline. Then export an MP4 with sound. Nothing to install.

**[▶ Open the live app](https://maruf50.github.io/MotionFX/)** · **[📖 Documentation](DOCUMENTATION.md)**

Built with **Next.js**, **TypeScript**, **Tailwind CSS**, the **Canvas 2D API** and the **Web Audio API**.

---

## 🚀 Features

### ✨ AI scene generation
- Describe the animation you want and MotionFX builds it from the editor's own elements, presets, effects and sounds.
- **Bring your own model**: Claude, ChatGPT, Gemini or DeepSeek. Your API key stays in your browser and is sent only to the provider you choose.
- **Reliable output**: every scene is validated, and invalid scenes go back to the model for one automatic repair round. If a model fails, the next one takes over.
- **Live progress** (thinking → writing → checking → building), cancel at any time, and your recent prompts are kept.
- The result opens as a new composition of normal layers and keyframes you can edit.

### 🎞️ Animation
- **Keyframe timeline**: position, scale, rotation, opacity and every element's own progress. Each keyframe can have its own easing (13 curves, from Expo and Elastic to Anticipate and Stepped).
- **Quick Animate**: 28 one-click In / Emphasis / Out presets that write editable keyframes, with stagger across multiple layers.
- **Transitions**: fade, scale and slide in / out on top of keyframes.
- **Loop behaviours**: pulse, heartbeat, float, bounce, swing, spin, orbit, shake, jelly and more, with keyframable speed and strength.
- **Wiggle** and **motion trails**.
- **Groups and parenting**: animate a whole scene or UI block as one unit.

### 🧩 Elements
- **Shapes**: rect, circle, star, polygon, pill, line and a pen tool for custom vector paths.
- **Text**: Google Fonts, multi-line layout, letter-spacing and shadows, plus 10 effects including typewriter, fade up, tracking, flicker and a number counter.
- **Cards**: 18 card motions, including focus-driven horizontal / vertical scroll and Coverflow. Cards can show any layer or group from the scene inside them.
- **Motion elements**: progress bars, branches, path followers, arrays, path drawing, buttons, cursors, graphs, particles (confetti, fireworks, snow, warp…) and a countdown / stopwatch **Timer** with flip, card and ring styles.
- **Media**: images, stickers and **video clips** with trim, speed, loop, fit and volume.

### 🎨 Effects & sound
- **Filter stack**: blur, glow, drop shadow, shine, colour adjust, B&W, hue cycle, wave, wobble, shatter, pixelate, RGB split, glitch, noise, long shadow, outline and more, with a keyframable master mix.
- **Blend modes** on every layer.
- **Synthesized sound design**: whoosh, click, pop, chime, impact, riser, typing, shimmer and an ambient music bed. You can also upload your own audio.

### 📦 Templates & export
- **7 templates**: AI Product Film, Glassmorphic SaaS, SaaS Product Launch, Logo Reveal, UI Micro-Interactions, Data Story & KPIs and Kinetic Brand Promo. Each one is built from groups you can take apart and reuse.
- **Export MP4** (H.264 + AAC) or **WebM** (VP9 + Opus) at 30 / 60 / 120 FPS. Rendering is **frame-exact** in browsers with WebCodecs (Chrome, Edge), with the soundtrack rendered alongside.
- **Projects**: multiple compositions, any resolution (16:9, 9:16, 1:1, 4K…), autosave in the browser, and `.motionfx.json` project files that embed their videos.

### ⚡ Editor
- Pixel-accurate selection: click through transparent areas, and click again to select the layer underneath.
- 50-step undo / redo, copy / paste, nudge and a full set of keyboard shortcuts (press `?` in the app).
- Built-in **Docs** reader (next to Undo / Redo).
- Fast on big scenes: playback updates only the canvas and playhead, not the whole interface.

---

## 🚦 Getting started

Requirements: **Node.js 20.9+**.

```bash
git clone https://github.com/maruf50/MotionFX.git
cd MotionFX
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Static production build (output in `out/`) |
| `npm run build:docs` | Build and copy the output to `docs/` |
| `npm run lint` | Run ESLint |

To use **AI generation**, open the **AI** tab in the left rail, pick a provider and paste your own API key.

---

## 🌐 Deployment

The app is a fully static Next.js export (`output: 'export'`), so it needs no server. Pushing to `main` runs the GitHub Actions workflow in `.github/workflows`, which builds the app and publishes it to GitHub Pages under `/MotionFX`. AI requests go straight from the browser to the provider you pick.

---

## 📁 Project structure

```
src/
├── app/                    # Next.js app: page, layout, global styles, /builder (vector shape builder)
├── context/
│   └── MotionContext.tsx   # Central store: layers, compositions, playback, undo / redo, actions
├── components/
│   ├── Header.tsx          # Top bar: file, compositions, templates, undo / redo, docs, export
│   ├── LeftSidebar/        # Create, Layers, Library and AI panels
│   ├── CanvasStage/        # Interactive canvas, selection, transform gizmo
│   ├── RightInspector/     # Design / Motion / Effects property panels
│   ├── Timeline/           # Transport, ruler, tracks and keyframe editing
│   ├── DocsModal.tsx       # In-app documentation reader
│   └── …                   # Export, resolution, shortcuts and shape-builder modals
├── modules/
│   ├── ai/                 # Providers, prompt, element catalog, validation, scene builder
│   ├── renderers/          # Canvas renderers for every element, filters, engine
│   ├── keyframes/          # Interpolation, transitions, loops and wiggle
│   ├── presets/            # Quick Animate motion presets
│   ├── export/             # WebCodecs + MediaRecorder export, MP4 / WebM muxers, offline audio
│   ├── audio/              # Web Audio sound synthesis
│   ├── templates/          # Template library
│   ├── docs/               # Documentation content (source of DOCUMENTATION.md)
│   └── …                   # assets, fonts, easing, layers, storage
└── types/
    └── motion.ts           # Data model for layers, keyframes, compositions
```

---

## 📜 Changelog

See [CHANGELOG.md](CHANGELOG.md) for release notes.

---

## 📄 License

MIT
