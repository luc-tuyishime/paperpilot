# Front end, step 3 — a clearer look and a "How it works" page

## What changed

- **A home page ("How it works")** that says in one sentence what PaperPilot does, with two
  buttons: *Add a paper* and *Ask a question*.
- **One hand-drawn explainer animation** (like a whiteboard sketch) that tells how PaperPilot works:
  1. **Add a paper:** the page draws itself, gets cut into passages (✂), and the passages slide onto
     the "your library" shelf, "each saved as numbers".
  2. **Ask a question:** a speech bubble, then a magnifying glass: "meaning → numbers".
  3. **It finds the passage:** arrows go to each passage with a score (0.41, 0.71, 0.38). The
     closest one is filled with yellow marker; the others fade.
  4. **You get the answer and its source:** the answer bubble with a yellow `1`, "✓ from p. 8", and an
     arrow back to the highlighted passage.
  It loops by itself (4.2 s per step); click a step to stop on it. With "reduce motion" on, it
  shows the last step and doesn't move. On a phone, the drawing scrolls sideways inside its frame.
- **A visual identity built on one idea: the highlighter.** Yellow only marks where an answer comes
  from: the highlighted passage, the `[n]` citations, the cited sources. Everything else is quiet
  (cool white, blue ink).
- **Two fonts:** Atkinson Hyperlegible for the interface (made for readability), Literata for paper
  text, answers and passages (a serif designed for reading long text).

## Files

- `src/features/home/HomePage.tsx`: the hero text and buttons.
- `src/features/home/HowItWorks.tsx`: the step buttons and the timer. A `step` number (0–3)
  changes every 2.6 s.
- `src/features/home/SketchScene.tsx`: the drawing. **rough.js** turns rectangles, lines and curves
  into wobbly hand-drawn SVG paths (fixed seed, so they look the same every time). Each path has
  `pathLength=1`, and CSS animates `stroke-dashoffset` from 1 to 0: that's what makes a line
  "draw itself". One group per step. The handwriting font is **Kalam**.
- `src/index.css`: colors and fonts at the top (`--hl` is the highlighter).
- `src/main.tsx`: loads the two fonts (`@fontsource/...`, installed with npm, no Google request).

## Run

```bash
cd web
npm install        # installs the fonts and rough.js
npm test           # 21 tests
npm run dev
```
