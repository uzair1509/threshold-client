/**
 * Persistent O/A level switch for the Subjects page. Two real buttons
 * in a role="group" (a segmented control), the active one carrying the
 * same --lemon/--ink as a ticked picker row.
 *
 * It only ever changes which subjects are *shown* — it never saves.
 *
 * Props:
 *   level     'A' | 'O'
 *   onChange(next)
 */
export default function LevelToggle({ level, onChange }) {
  return (
    <div className="level-seg-wrap">
      <p className="level-seg-label">Your level</p>
      <div className="level-seg" role="group" aria-label="Choose exam level">
        <button type="button" aria-pressed={level === 'O'} onClick={() => onChange('O')}>
          <span className="level-seg__tick" aria-hidden="true" hidden={level !== 'O'}>&#10003;</span>
          O Level &amp; IGCSE
        </button>
        <button type="button" aria-pressed={level === 'A'} onClick={() => onChange('A')}>
          <span className="level-seg__tick" aria-hidden="true" hidden={level !== 'A'}>&#10003;</span>
          A Level
        </button>
      </div>
    </div>
  )
}
