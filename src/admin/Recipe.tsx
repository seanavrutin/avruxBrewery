import type { BeerFields } from '../../shared/schema.ts'
import { Icon } from './parts.tsx'

type Step = { time?: string; text: string; tips: string[] }
type Section = { title: string; day?: number; steps: Step[] }

/** Reads the plain lines Sean types: "# " opens a section, "> " explains the step above, "15:00 " is the timer. */
function sections(lines: string[]): Section[] {
  const all: Section[] = []
  for (const line of lines.map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith('#')) {
      const title = line.replace(/^#+\s*/, '')
      const day = title.match(/^יום (\d+)\s*[:·–-]\s*(.+)/)
      all.push(day ? { title: day[2], day: Number(day[1]), steps: [] } : { title, steps: [] })
      continue
    }
    if (!all.length) all.push({ title: 'הכנה', steps: [] })
    const { steps } = all.at(-1)!
    // In Hebrew text < and > look swapped, so both work
    if (/^[<>]/.test(line) && steps.length) steps.at(-1)!.tips.push(line.slice(1).trim())
    else {
      const [, time, text] = line.match(/^(\d{1,2}:\d{2})\s+(.+)/) ?? [, undefined, line.replace(/^[<>]\s*/, '')]
      steps.push({ time, text: text!, tips: [] })
    }
  }
  return all
}

const date = (brewDate: string, day = 0) => {
  const at = new Date(`${brewDate}T00:00:00Z`)
  at.setUTCDate(at.getUTCDate() + day)
  return at.toLocaleDateString('he-IL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' })
}

const AMOUNT = /(\d[\d.,–-]*\s(?:גרם|ק״ג|מ״ל|ליטר|מעלות|דקות|שעות|ימים))/
/** Amounts stand out, so they are found at a glance next to the pot. */
const Text = ({ children }: { children: string }) => <>{children.split(AMOUNT).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>

/** The recipe laid out for reading. */
export function Recipe({ beer }: { beer: BeerFields }) {
  const facts = [
    ['ליטרים', beer.batchLiters], ['אלכוהול', beer.abv !== null && `${beer.abv}%`], ['OG', beer.og?.toFixed(3)], ['FG', beer.fg?.toFixed(3)], ['IBU', beer.ibu],
    ['בישול', beer.brewDate && date(beer.brewDate)], ['בקבוק', beer.bottlingDate && date(beer.bottlingDate)],
  ].filter(([, value]) => value)
  return (
    <div className="recipe">
      {facts.length > 0 && <dl className="facts">{facts.map(([name, value]) => <div key={String(name)}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
      {beer.ingredients.length > 0 && (
        <>
          <h2>מרכיבים</h2>
          <ul className="group">
            {beer.ingredients.map(({ name, amount, timing }, i) => (
              <li className="ingredient" key={i}>
                <span><bdi>{name}</bdi>{timing && <span className="hint">{timing}</span>}</span>
                <b><bdi>{amount}</bdi></b>
              </li>
            ))}
          </ul>
        </>
      )}
      {beer.steps.length > 0 && <h2>מהלך ההכנה</h2>}
      {sections(beer.steps).map(({ title, day, steps }, i) => (
        <details className="group" key={i} open={i === 0}>
          <summary>
            {day !== undefined && <span className="day">יום <b>{day}</b></span>}
            <span className="grow"><strong>{title}</strong>{day !== undefined && beer.brewDate && <span className="hint">{date(beer.brewDate, day)}</span>}</span>
            <Icon name="open" />
          </summary>
          <ol>
            {steps.map(({ time, text, tips }, n) => (
              <li key={n}>
                <span className={time ? 'mark time' : 'mark'}>{time ?? (steps.some((s) => s.time) ? '•' : n + 1)}</span>
                <div><p><Text>{text}</Text></p>{tips.map((tip, t) => <p className="hint" key={t}><Text>{tip}</Text></p>)}</div>
              </li>
            ))}
          </ol>
        </details>
      ))}
      {beer.notes && <><h2>הערות</h2><p className="group notes" dir="auto">{beer.notes}</p></>}
    </div>
  )
}
