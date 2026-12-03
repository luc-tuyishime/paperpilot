import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { RoughGenerator } from 'roughjs/bin/generator'
import type { Options } from 'roughjs/bin/core'

/**
 * "How it works", drawn like a whiteboard explainer.
 *
 * rough.js turns rectangles, lines and curves into wobbly hand-drawn SVG paths (fixed seed: same
 * drawing every time). Each path has pathLength=1, and CSS animates stroke-dashoffset 1 → 0, so
 * lines draw themselves. Each step adds one group; the passages also slide from the paper onto
 * the library shelf.
 */

const gen = new RoughGenerator({ options: { seed: 11, roughness: 1.3, bowing: 1.2, strokeWidth: 2 } })
type Shape = ReturnType<RoughGenerator['rectangle']>

function Paths({ shape }: { shape: Shape }) {
  return (
    <>
      {gen.toPaths(shape).map((p, i) => (
        <path
          key={i}
          d={p.d}
          strokeWidth={p.strokeWidth}
          pathLength={1}
          strokeLinecap="round"
          style={{ stroke: p.stroke, fill: p.fill ?? 'none' }}
          className={p.fill && p.fill !== 'none' ? 'filled' : undefined}
        />
      ))}
    </>
  )
}

/** One part of the drawing: hidden until `on`, then drawn in after `delay` seconds. */
function Group({ on, delay = 0, className = '', style, children }: {
  on: boolean; delay?: number; className?: string; style?: CSSProperties; children: ReactNode
}) {
  return (
    <g className={`sk${on ? ' sk-on' : ''} ${className}`} style={{ ['--d' as string]: `${delay}s`, ...style }}>
      {children}
    </g>
  )
}

function T({ x, y, size = 16, color, bold, anchor, children, className = 'sk-text' }: {
  x: number; y: number; size?: number; color?: string; bold?: boolean; anchor?: 'middle' | 'end'
  children: ReactNode; className?: string
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={bold ? 700 : 400} textAnchor={anchor} className={className}
      style={color ? { fill: color } : undefined}>
      {children}
    </text>
  )
}

const ink: Options = { stroke: 'currentColor' }
const thin: Options = { stroke: 'currentColor', strokeWidth: 1.3, roughness: 1.8 }
const blue: Options = { stroke: 'var(--blue)' }
const grey: Options = { stroke: 'var(--pencil)', strokeWidth: 1.4 }

// the three passages on the shelf (final positions) and where they start (on the paper)
const CARDS = [
  { y: 84, page: 'p. 3', lines: ['the encoder has', '6 identical layers'], from: [-236, 40] },
  { y: 168, page: 'p. 8', lines: ['reaches 28.4 BLEU', 'on English–German'], from: [-236, 14] },
  { y: 252, page: 'p. 7', lines: ['trained 3.5 days', 'on 8 GPUs'], from: [-236, -14] },
]
const CX = 272
const CW = 192
const CH = 64

export function SketchScene({ step }: { step: number }) {
  const s = useMemo(() => {
    const arrowHead = (x: number, y: number, dx: number, dy: number, o: Options) => {
      const a = Math.atan2(dy, dx)
      const L = 13
      return gen.linearPath([
        [x - L * Math.cos(a - 0.45), y - L * Math.sin(a - 0.45)],
        [x, y],
        [x - L * Math.cos(a + 0.45), y - L * Math.sin(a + 0.45)],
      ], o)
    }
    return {
      // step 1: the paper, cut into passages, filed on the shelf
      paper: gen.rectangle(22, 66, 172, 236, ink),
      fold: gen.linearPath([[164, 66], [194, 96]], ink),
      lines: [118, 136, 154, 172, 190, 208, 226, 244, 262].map((y, i) =>
        gen.line(40, y, i % 3 === 2 ? 140 : 176, y + 1, thin)),
      cut1: gen.line(10, 160, 206, 158, { ...grey, strokeLineDash: [7, 6] }),
      cut2: gen.line(10, 236, 206, 234, { ...grey, strokeLineDash: [7, 6] }),
      shelf: gen.rectangle(252, 56, 232, 284, { ...ink, strokeLineDash: [10, 6], strokeWidth: 1.6 }),
      cards: CARDS.map((c) => gen.rectangle(CX, c.y, CW, CH, { ...ink, strokeWidth: 1.8 })),
      toShelf: gen.curve([[200, 330], [232, 362], [262, 352]], grey),
      toShelfHead: arrowHead(262, 352, 1, -0.3, grey),

      // step 2: the question becomes numbers
      question: gen.rectangle(530, 40, 216, 80, ink),
      qTail: gen.linearPath([[700, 120], [712, 140], [680, 120]], ink),
      lens: gen.circle(604, 186, 52, { ...ink, strokeWidth: 2.4 }),
      handle: gen.line(622, 204, 646, 228, { ...ink, strokeWidth: 4 }),
      qToLens: gen.curve([[620, 124], [612, 140], [606, 158]], grey),
      qToLensHead: arrowHead(606, 158, -0.1, 1, grey),

      // step 3: compare meanings, the closest passage wins
      toA: gen.curve([[576, 178], [530, 140], [468, 118]], grey),
      toAHead: arrowHead(468, 118, -1, -0.3, grey),
      toC: gen.curve([[578, 196], [530, 250], [468, 282]], grey),
      toCHead: arrowHead(468, 282, -1, 0.4, grey),
      toB: gen.curve([[576, 187], [520, 196], [468, 200]], { stroke: 'var(--blue)', strokeWidth: 3 }),
      toBHead: arrowHead(468, 200, -1, 0, { stroke: 'var(--blue)', strokeWidth: 3 }),
      bestFill: gen.rectangle(CX + 4, CARDS[1].y + 4, CW - 8, CH - 8, { stroke: 'none', fill: 'var(--hl)', fillStyle: 'solid', roughness: 1.6 }),
      best: gen.rectangle(CX + 4, CARDS[1].y + 4, CW - 8, CH - 8, {
        stroke: 'none', fill: 'var(--hl-deep)', fillStyle: 'hachure', hachureGap: 7, fillWeight: 2, hachureAngle: -38,
      }),

      // step 4: the answer points back to its passage
      answer: gen.rectangle(530, 262, 216, 100, blue),
      chip: gen.rectangle(700, 298, 28, 26, { stroke: 'var(--hl-ink)', fill: 'var(--hl)', fillStyle: 'solid', strokeWidth: 1.4 }),
      back: gen.curve([[528, 306], [496, 290], [478, 248]], { stroke: 'var(--blue)', strokeWidth: 2.2 }),
      backHead: arrowHead(474, 238, -0.35, -1, { stroke: 'var(--blue)', strokeWidth: 2.2 }),
    }
  }, [])

  const found = step >= 2

  return (
    <svg className="sketch" viewBox="0 0 760 410" role="img"
      aria-label="A paper is cut into passages and filed in your library. A question is turned into numbers, the closest passage is found and highlighted, and the answer points back to it.">
      {/* ---------- step 1: add a paper ---------- */}
      <Group on>
        <Paths shape={s.paper} />
        <Paths shape={s.fold} />
        {s.lines.map((l, i) => <Paths key={i} shape={l} />)}
        <T x={38} y={92} size={17} bold>Attention Is All</T>
        <T x={38} y={110} size={17} bold>You Need</T>
      </Group>
      <T x={108} y={56} size={14} anchor="middle" className="sk-static"
        color={step === 0 ? 'var(--warn)' : 'var(--ok)'}>{step === 0 ? 'reading the PDF…' : 'ready ✓'}</T>

      <Group on delay={0.7}>
        <Paths shape={s.cut1} />
        <Paths shape={s.cut2} />
        <T x={6} y={152} size={15} color="var(--pencil)">✂</T>
      </Group>

      <Group on delay={1.1}>
        <Paths shape={s.shelf} />
        <T x={368} y={48} size={16} bold anchor="middle" color="var(--blue)">your library</T>
      </Group>

      {/* the best match gets a highlighter scribble, drawn under its words */}
      <Group on={found} delay={0.9}>
        <Paths shape={s.bestFill} />
        <Paths shape={s.best} />
      </Group>

      {CARDS.map((c, i) => (
        <Group key={c.page} on delay={1.3 + i * 0.3}
          className={`card${found && i !== 1 ? ' dim' : ''}`}
          style={{ ['--fx' as string]: `${c.from[0]}px`, ['--fy' as string]: `${c.from[1]}px` }}>
          <Paths shape={s.cards[i]} />
          <T x={CX + 14} y={c.y + 27} size={16} color={found && i === 1 ? 'var(--hl-ink)' : undefined}>{c.lines[0]}</T>
          <T x={CX + 14} y={c.y + 49} size={16} color={found && i === 1 ? 'var(--hl-ink)' : undefined}>{c.lines[1]}</T>
          <T x={CX + CW - 10} y={c.y + 20} size={12} anchor="end" color="var(--pencil)">{c.page}</T>
        </Group>
      ))}

      <Group on delay={2.3}>
        <Paths shape={s.toShelf} />
        <Paths shape={s.toShelfHead} />
        <T x={22} y={330} size={14} color="var(--pencil)">1 paper → small passages,</T>
        <T x={268} y={372} size={14} color="var(--blue)">each saved as numbers: [0.12, −0.43, 0.88 …]</T>
      </Group>

      {/* ---------- step 2: ask a question ---------- */}
      <Group on={step >= 1}>
        <Paths shape={s.question} />
        <Paths shape={s.qTail} />
        <T x={546} y={73} size={17}>What BLEU score does</T>
        <T x={546} y={98} size={17}>the Transformer get?</T>
      </Group>
      <Group on={step >= 1} delay={0.8}>
        <Paths shape={s.qToLens} />
        <Paths shape={s.qToLensHead} />
        <Paths shape={s.lens} />
        <Paths shape={s.handle} />
        <T x={604} y={192} size={20} bold anchor="middle">?</T>
        <T x={652} y={176} size={14} color="var(--blue)">meaning</T>
        <T x={652} y={194} size={14} color="var(--blue)">→ numbers</T>
      </Group>

      {/* ---------- step 3: find the closest passage ---------- */}
      <Group on={found} className={step >= 3 ? 'card dim' : 'card'}>
        <Paths shape={s.toA} />
        <Paths shape={s.toAHead} />
        <Paths shape={s.toC} />
        <Paths shape={s.toCHead} />
        <T x={528} y={164} size={14} color="var(--pencil)">0.41</T>
        <T x={528} y={236} size={14} color="var(--pencil)">0.38</T>
      </Group>
      <Group on={found} delay={0.4}>
        <Paths shape={s.toB} />
        <Paths shape={s.toBHead} />
        <T x={490} y={186} size={16} bold color="var(--blue)">0.71</T>
        <T x={526} y={186} size={13} color="var(--blue)">closest</T>
      </Group>

      {/* ---------- step 4: answer with its source ---------- */}
      <Group on={step >= 3}>
        <Paths shape={s.answer} />
        <T x={546} y={296} size={18} color="var(--blue)">28.4 BLEU on</T>
        <T x={546} y={322} size={18} color="var(--blue)">English–German</T>
      </Group>
      <Group on={step >= 3} delay={0.6}>
        <Paths shape={s.chip} />
        <T x={714} y={317} size={15} bold anchor="middle" color="var(--hl-ink)" className="sk-text ui">1</T>
        <Paths shape={s.back} />
        <Paths shape={s.backHead} />
      </Group>
      <Group on={step >= 3} delay={1.2}>
        <T x={546} y={350} size={15} bold color="var(--ok)">✓ from p. 8</T>
      </Group>
    </svg>
  )
}
