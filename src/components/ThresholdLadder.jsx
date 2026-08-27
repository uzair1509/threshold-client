import { GRADES } from '../lib/adapters'

/**
 * The ladder: grade bands drawn to scale against the paper's raw max,
 * with the reader's own mark cut across them.
 *
 * This is the thing a threshold table can't show — how WIDE each grade
 * is. A 14-mark gap between a and b and a 4-mark gap between d and e
 * are the same two rows in a table and completely different realities.
 *
 * Bands run a (top) down to u (bottom). Cambridge publishes component
 * thresholds for a-e only; A* is a syllabus-total award and gets no
 * band here.
 */
export default function ThresholdLadder({ grades, maxMark, mark }) {
  const a = grades.a
  if (a == null || !maxMark) return null

  // Band tops, descending: a runs from its line up to the paper max.
  const bands = []
  let upper = maxMark
  for (const g of GRADES) {
    const lower = grades[g]
    if (lower == null) continue
    bands.push({ grade: g, lower, upper, span: upper - lower })
    upper = lower
  }
  if (upper > 0) bands.push({ grade: 'u', lower: 0, upper, span: upper })

  const pct = (v) => `${(v / maxMark) * 100}%`
  const markPlaced = Number.isFinite(mark) && mark >= 0 && mark <= maxMark

  // Near the floor or ceiling the label would hang outside the frame
  // and get clipped, so it flips inward at both ends.
  const ratio = markPlaced ? mark / maxMark : null
  const edge = ratio == null ? 'mid' : ratio < 0.12 ? 'low' : ratio > 0.9 ? 'high' : 'mid'

  return (
    <div className="ladder" role="img"
      aria-label={`Grade bands out of ${maxMark}`}>
      {bands.map((b) => (
        <div
          key={b.grade}
          className={`ladder__band ladder__band--${b.grade}`}
          style={{ height: pct(b.span) }}
        >
          <span className="ladder__grade">{b.grade}</span>
          <span className="ladder__span">
            {b.lower}&ndash;{b.upper}
          </span>
        </div>
      ))}

      {markPlaced && (
        <div
          className="ladder__mark"
          data-edge={edge}
          style={{ bottom: pct(mark) }}
        >
          <span className="ladder__mark-label">{mark}</span>
        </div>
      )}
    </div>
  )
}
