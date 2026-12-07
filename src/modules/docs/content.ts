/**
 * MotionFX Studio documentation (Markdown).
 * Shown in the in-app Docs reader (book icon next to Undo / Redo) and exported to DOCUMENTATION.md.
 * Keep headings as "## " for chapters and "### " for sections — the reader builds its contents from them.
 */
export const DOCS_MARKDOWN = `# MotionFX Studio — Documentation

MotionFX is a browser-based motion graphics editor. You build scenes from layers, animate them with keyframes, presets and procedural behaviours, add sound, and export a video.

## Getting started

### The workspace
- **Left rail** — *Create* (add elements), *Layers* (the layer stack) and *Library* (templates). Collapse the panel with the button at the bottom of the rail.
- **Canvas** — the stage. The HUD under it has quick scale / rotate controls for the selected layer.
- **Inspector (right)** — properties of the selected layer in three tabs: **Design** (what it looks like), **Motion** (how it moves) and **Effects** (filters & motion trail). Sections collapse and remember their state.
- **Timeline (bottom)** — layer bars, keyframes and the playhead. Drag the dividers between panels to resize them.

### Your first animation
1. Click **Rect** in *Create*. It appears in the middle of the canvas.
2. Open the **Motion** tab and click **Pop In** in *Quick Animate*.
3. Press **Space** to play. That's it — the preset wrote real keyframes you can edit in the timeline.

> Tip: press **?** at any time to see every keyboard shortcut.

## Canvas & selection

### Selecting
- **Click** a layer to select it. Clicks go *through* transparent pixels, so you can click a shape that sits behind a ring or between letters.
- **Click again** on the selected layer (without dragging) to select the layer **underneath** it at that spot. Keep clicking to cycle.
- **Alt + click** jumps straight to the layer beneath.
- **Shift / Ctrl + click** adds to the selection. **Ctrl + A** selects everything, **Esc** clears it.

### Moving & transforming
- Drag a layer to move it (a 3 px dead-zone stops accidental nudges). **Arrow keys** nudge 1 px, **Shift + arrows** 10 px.
- Drag the **corner / edge handles** to scale and the **top knob** to rotate.
- **Snapping** (S) snaps to the canvas centre and other layers' centres.
- **Lock** a layer (padlock in the layer stack or inspector header) to stop it being selected or dragged on the canvas.

### Editing text
Double-click a text layer to edit it on the canvas. **Enter** confirms, **Shift + Enter** adds a line.

## Layers, groups & parenting

### Groups
- Select layers and press the **folder +** button in the layer stack to group them. Groups show their children indented underneath.
- A group has its own position, scale, rotation and opacity. **Animating the group animates everything inside it** — the best way to move a whole card, scene or UI block.
- **Hiding a group hides its children.** Use this for "source" layers that are displayed inside a card.
- Collapse / expand a group with the chevron next to its name.

### Parenting
Any layer can be parented to another in **Motion → Hierarchy**. Children use coordinates *relative* to the parent and inherit its movement, scale, rotation and opacity.

### Organising
- Drag rows in the layer stack to reorder (top = in front).
- **Label colours** (Design → Appearance) colour-code rows in the stack.
- **Blend modes** (Design → Appearance): Multiply, Screen, Overlay, Add, Difference and more.

## Timeline & keyframes

### Adding keyframes
- Click the **◆ diamond** next to any property in the inspector to add / remove a keyframe at the playhead.
- **Auto Keyframe** (timeline toolbar) records a keyframe whenever you change a value.
- Once a property has keyframes, editing it at a new time adds a keyframe there automatically.

### Editing keyframes
- Drag diamonds to retime them; drag on empty track space to **box-select** several and move them together.
- Select a keyframe to open **Motion → Selected Keyframe**: edit its time, value and **easing**. Each keyframe can have its own easing curve; otherwise the layer's *Interpolation Curve* is used.
- **Delete / Backspace** removes selected keyframes (or the selected layers if no keyframes are selected).

### Layer timing
- Drag a layer bar to move it in time; drag its ends to trim.
- **[** and **]** set the in / out point to the playhead. **Ctrl + Shift + D** splits a layer at the playhead.

### Easing curves
Smooth Ease Out, Ease In & Out, Linear, Overshoot (Back Out), Elastic, Bounce, Ease In, Sine In & Out, Expo Out, Expo In & Out, Circular Out, Anticipate (pulls back first) and Stepped (stop-motion).

## Elements

### Basic shapes
Line, Rect, Circle, Star, Polygon, Pill and **Pen** (draw a custom vector path). Every shape has fill / stroke colours (solid or gradient), border style (solid, dashed, dotted, animated "marching ants") and corner radius.

### Special shapes
- **Bar** — progress bar (horizontal, vertical, pill or radial ring) with keyframable fill %.
- **Branch** — growing tree / connector lines with keyframable growth.
- **Path Move** — objects travelling along an editable path.
- **Array** — grid of shapes / emoji / text with pop, wave, ripple and snake reveals.
- **Cards** — card stacks, carousels and scrollers. See *Cards*.
- **Path Draw** — a line that draws itself, with optional text riding along it.
- **Button** — pill / outline / glass / toggle buttons with press, glow and shimmer animations.
- **Cursor** — an animated pointer with click ripples, for UI demos.
- **Graph** — column, bar, line, area, pie / donut and combo charts that grow in.
- **Particles** — confetti, burst, fireworks, snow, rain, bubbles, sparkle, fireflies, warp and smoke.
- **Timer** — countdown or stopwatch that starts with the layer. Type the start and stop time ("1:30", "1h 30m", "2d 4:00:00"), set the speed (or **Fit to layer** so it ends with the layer), pick a format (SS up to DD:HH:MM:SS, optional hundredths) and a style: plain, cards, split-flap **flip** or a progress **ring**. Digits can roll or pop as they change, turn a warning colour in the last seconds, and blink when finished.

### Text, images & stickers
- **Text** supports Google Fonts, multiple lines, alignment, letter-spacing, line-height, ALL CAPS and shadows.
- **Upload** images (PNG / JPG / SVG) or add **Stickers**.

## Motion tools

### Quick Animate (Motion tab)
One-click presets that write editable keyframes with their own easing:
- **In** — Fade In, Pop In, Rise Up, Drop Down, From Left / Right, Bounce In, Zoom In, Spin In, Elastic, Flip In, Stretch.
- **Emphasis** — Pulse, Shake, Wobble, Jump, Rubber, Tada, Flash, Spin 360°.
- **Out** — Fade Out, Pop Out, Sink Down, Float Up, Exit Left / Right, Zoom Out, Spin Out.

*Placement:* entrances go at the layer's start, exits end at the layer's end and emphasis goes at the playhead (or choose **At playhead**). Select several layers to apply a preset with a **stagger**.

### Transitions
Fade, Scale and **Slide** in / out on top of the keyframes, each with *In & Out*, *In only* or *Out only*, a duration and an optional easing.

### Loop Behaviors
Ambient motion with zero keyframes: Pulse, Heartbeat, Breathe, Float, Bounce, Swing, Spin, Orbit, Shake, Jelly and Blink — each with speed and strength. Put a loop on a **group** to move everything inside it together. Speed and strength can be keyframed with the ◆ next to each slider: ramp speed from 0 to ease a spin in, or strength down to 0 to let a float settle. A negative strength reverses Spin and Orbit.

### Wiggle
Smooth random hand-held motion for position, rotation and scale, with frequency and a re-rollable seed.

### Motion Trail (Effects tab)
Leaves fading copies of a moving layer behind it — great for kinetic type and fast moves.

## Cards

### Presets
- **Scroll →, Scroll ↓, Coverflow** — focus-driven lists (see below).
- **Deck** — Depth Stack, Swipe, Queue, Stack Shift, Shuffle, Float.
- **Spread & Reveal** — Spread, Fan, Row, Cascade, Grid Pop, Deal Out.
- **Showcase** — Flip, 3D Carousel, Drop In.

Deck / reveal presets run on **Animation Progress** (0–100 %, keyframable) or loop over the animation duration.

### Focus Card (scroll presets)
**Focus Card** is a keyframable number where **1 = the first card**. The focused card is centred, full size and fully visible; its neighbours are dimmed and smaller; cards two steps away nearly vanish. Decimals sit between cards, so keyframing **1 → 4** scrolls smoothly.
- Number buttons jump to a card. **"Keyframe a tour through all cards"** writes a hold-and-glide sequence from the playhead.
- Neighbour settings: Gap, Side Opacity, Side Scale, Side Blur, Side Tilt (Coverflow), Visible Each Side and **Wrap around**.

### Scene layers inside cards
Cards can display any other layer **or group** from the scene — live, animated and clipped to the card's shape.
1. Build each card's content as a group (e.g. icon + title + lines).
2. Select the card layer → **Design → Deck → "Fill cards from scene layers…"**, tick the groups in order and press **Create**. The originals are hidden by default (hiding a group hides its children).
3. Per card: Fit / Fill / Original, Zoom and X / Y offset.

## Text effects
Typewriter, Cyber Morph, Wave, Cascade, Neon Pulse, Fade Up, Tracking In, Flicker, Elastic Scale In and **Number Counter** (from / to, prefix, suffix, decimals, thousands separator). Effects play over *Animation Progress* — keyframe it for exact timing, or let it auto-play using *Speed*. *Letter Stagger* controls how spread out per-letter effects are.

## Effects (filters)
Stack any number of filters on a layer (Effects tab), reorder, toggle and duplicate them:
- **Blur & Light** — Blur, Glow, Drop Shadow, Shine (light sweep), Strobe.
- **Color** — Adjust (brightness / contrast / saturation / hue), B&W, Sepia, Invert, Hue Cycle.
- **Distort** — Wave, Wobble, Shatter.
- **Stylize** — Pixelate, RGB Split, Glitch, Noise, Long Shadow, Outline.

**Master FX Mix** scales the whole stack and can be keyframed to fade effects in and out.

## Audio & sound design
- **Music/SFX** adds synthesized sounds: Whoosh, Click, Jump, Fade & Swell, Grow & Rise, Pop, Chime, Impact, Laser, Swish, **Ambient Music Bed**, **Typing**, **Shimmer** and **Riser**. The music bed and typing stretch to the layer's length.
- Upload your own MP3 / WAV / OGG as a custom track.
- Each sound is a layer on the timeline: drag it to retime, set volume / pitch, mute or loop it. Sounds stop when you pause and are included in exported videos.

## Templates
Open from **Templates** (top bar) or the **Library** tab. Every template is built the way you'd build it by hand — scenes are groups, UI blocks are nested groups, card carousels use card layers that show hidden groups, and all sound cues live in a collapsed *♪ Sound Design* group.
- **AI Product Film** (20 s) — logo, dashboard "camera" group, pull-back, orbiting updates, AI chat, Coverflow feature cards, star wipe and end card.
- **Glassmorphic SaaS** (16 s) — frosted-glass fintech story with a vertical-scroll transaction list and a stack-shift notification deck.
- **SaaS Product Launch**, **Logo Reveal**, **UI Micro-Interactions**, **Data Story & KPIs** and **Kinetic Brand Promo**.

Use **Add as Group** to drop a whole template into your current scene, or drag single layers from the Library.

## Project, compositions & export
- **Compositions** — several scenes per project (composition menu in the top bar). Templates open in their own composition.
- **Resolution** — click the size readout (e.g. 800 × 450) to pick presets (16:9, 9:16, 1:1, 4K …). Layers scale proportionally.
- **Duration** — set in the timeline toolbar.
- **Save / Open** — Ctrl + S / Ctrl + O save and load \`.motionfx.json\` project files. Your work is also kept in the browser automatically.
- **Export** — choose FPS and render a video (with audio).

## Keyboard shortcuts

| Action | Keys |
| --- | --- |
| Play / pause | Space |
| Step one frame back / forward | , / . |
| Jump to start / end | Home / End |
| Undo / Redo | Ctrl + Z / Ctrl + Shift + Z (or Ctrl + Y) |
| Copy / Cut / Paste layers | Ctrl + C / Ctrl + X / Ctrl + V |
| Duplicate selection | Ctrl + D |
| Select all / clear selection | Ctrl + A / Esc |
| Delete keyframes or layers | Delete / Backspace |
| Nudge (Shift = 10 px) | Arrow keys |
| Select layer beneath | Alt + click (or click the selected layer again) |
| Toggle snapping | S |
| Merge selected layers | Ctrl + E |
| Set in / out point | [ / ] |
| Split layer at playhead | Ctrl + Shift + D |
| Save / Save as / Open | Ctrl + S / Ctrl + Shift + S / Ctrl + O |
| Shortcut sheet | ? |

## Performance tips
- Playback only redraws the canvas and playhead; the inspector catches up when you pause, so long timelines stay smooth.
- Heavy filters (Long Shadow, Outline, Glitch) on large layers cost the most — prefer them on small elements, or keep their *Intensity* moderate.
- Collapse groups you're not editing and hide layers you don't need while working.
`;
