import { Fragment } from 'react'

/** Shows the answer and turns each [n] into a button that points at source n. */
export function AnswerText({
  text,
  sourceCount,
  onCite,
}: {
  text: string
  sourceCount: number
  onCite: (n: number) => void
}) {
  const parts = text.split(/(\[\d+\])/g)
  return (
    <>
      {parts.map((part, i) => {
        const match = /^\[(\d+)\]$/.exec(part)
        const n = match ? Number(match[1]) : 0
        if (n >= 1 && n <= sourceCount) {
          return (
            <button key={i} type="button" className="cite" onClick={() => onCite(n)} aria-label={`Source ${n}`}>
              {n}
            </button>
          )
        }
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}
