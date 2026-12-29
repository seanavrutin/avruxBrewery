import { useState, type FormEvent } from 'react'
import { BEER_STATUSES, beerFields, type Beer, type BeerFields } from '../../shared/schema.ts'
import { errorText, save, useCollection } from './firebase.ts'

const STATUS: Record<Beer['status'], string> = {
  idea: 'רעיון',
  planned: 'מתוכננת',
  fermenting: 'בתסיסה',
  conditioning: 'ביישון',
  ready: 'מוכנה',
  finished: 'נגמרה',
}

const EMPTY: BeerFields = {
  name: '', style: '', status: 'idea', description: '', batchLiters: null, abv: null, ibu: null, og: null, fg: null,
  brewDate: '', bottlingDate: '', ingredients: [], steps: [], notes: '', canvaUrl: '', labelImageUrl: '', links: [],
}

export function Beers() {
  const { items, error } = useCollection<Beer>('beers')
  const [editing, setEditing] = useState<Beer | 'new'>()

  if (editing) return <BeerForm beer={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />
  return (
    <>
      <div className="bar">
        <h1>בירות</h1>
        <button className="primary" onClick={() => setEditing('new')}>בירה חדשה</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {items?.length === 0 && <p>עוד אין בירות ביומן. הוסיפו את האצווה הראשונה.</p>}
      <ul className="rows">
        {items?.map((beer) => (
          <li key={beer.id}>
            <div className="grow">
              <strong>{beer.name}</strong>
              <div className="hint">{[beer.style, STATUS[beer.status], beer.brewDate].filter(Boolean).join(', ')}</div>
            </div>
            {beer.canvaUrl && <a href={beer.canvaUrl} target="_blank" rel="noreferrer">תווית ב־Canva</a>}
            <button onClick={() => setEditing(beer)}>פתיחה</button>
          </li>
        ))}
      </ul>
    </>
  )
}

type TextKey = 'name' | 'style' | 'brewDate' | 'bottlingDate' | 'canvaUrl' | 'labelImageUrl'
type NumberKey = 'batchLiters' | 'abv' | 'ibu' | 'og' | 'fg'

function BeerForm({ beer, onClose }: { beer?: Beer; onClose: () => void }) {
  const [draft, setDraft] = useState<BeerFields>({ ...EMPTY, ...beer })
  const [error, setError] = useState('')
  const set = (changes: Partial<BeerFields>) => setDraft((d) => ({ ...d, ...changes }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    // parse() also drops id and timestamps, which save() manages
    const parsed = beerFields.safeParse({ ...draft, steps: draft.steps.filter((s) => s.trim()) })
    if (!parsed.success) return setError(`יש לתקן: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`)
    try {
      await save('beers', beer?.id, parsed.data)
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }

  const text = (key: TextKey, label: string, type = 'text') => (
    <label>
      {label}
      <input type={type} dir={type === 'url' ? 'ltr' : type === 'text' ? 'auto' : undefined} required={key === 'name'} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  )
  const number = (key: NumberKey, label: string) => (
    <label>
      {label}
      <input type="number" step="any" value={draft[key] ?? ''} onChange={(e) => set({ [key]: e.target.value === '' ? null : e.target.valueAsNumber })} />
    </label>
  )

  return (
    <form className="admin" onSubmit={submit}>
      <h1>{beer?.name ?? 'בירה חדשה'}</h1>
      <div className="fields">
        {text('name', 'שם')}
        {text('style', 'סגנון')}
        <label>
          מצב
          <select value={draft.status} onChange={(e) => set({ status: e.target.value as Beer['status'] })}>
            {BEER_STATUSES.map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
          </select>
        </label>
        {text('brewDate', 'תאריך בישול', 'date')}
        {text('bottlingDate', 'תאריך בקבוק', 'date')}
        {number('batchLiters', 'נפח (ליטר)')}
        {number('og', 'OG')}
        {number('fg', 'FG')}
        {number('abv', 'אלכוהול (%)')}
        {number('ibu', 'IBU')}
        <label className="wide">
          תיאור (מופיע בדף המכירה)
          <textarea dir="auto" rows={3} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
        </label>
      </div>
      <h2>מתכון</h2>
      <Lines
        legend="מרכיבים"
        columns={{ name: 'מרכיב', amount: 'כמות', timing: 'מתי' }}
        rows={draft.ingredients}
        onChange={(ingredients) => set({ ingredients })}
      />
      <label>
        שלבים (שלב בכל שורה)
        <textarea dir="auto" rows={6} value={draft.steps.join('\n')} onChange={(e) => set({ steps: e.target.value.split('\n') })} />
      </label>
      <label>
        הערות פרטיות
        <textarea dir="auto" rows={5} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
      <h2>עיצוב וקישורים</h2>
      <div className="fields">
        {text('canvaUrl', 'קישור לעיצוב ב־Canva', 'url')}
        {text('labelImageUrl', 'קישור לתמונת התווית', 'url')}
      </div>
      <Lines legend="קישורים נוספים" columns={{ label: 'שם', url: 'https://' }} rows={draft.links} onChange={(links) => set({ links })} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="bar">
        <button className="primary">שמירה</button>
        <button type="button" onClick={onClose}>ביטול</button>
      </div>
    </form>
  )
}

function Lines<T extends Record<string, string>>(props: {
  legend: string
  columns: Record<keyof T & string, string>
  rows: T[]
  onChange: (rows: T[]) => void
}) {
  const { legend, columns, rows, onChange } = props
  const keys = Object.keys(columns) as (keyof T & string)[]
  return (
    <fieldset>
      <legend>{legend}</legend>
      {rows.map((row, index) => (
        <div className="line" key={index}>
          {keys.map((key) => (
            <input
              key={key}
              dir="auto"
              aria-label={columns[key]}
              placeholder={columns[key]}
              value={row[key]}
              onChange={(e) => onChange(rows.map((r, i) => (i === index ? { ...r, [key]: e.target.value } : r)))}
            />
          ))}
          <button type="button" onClick={() => onChange(rows.filter((_, i) => i !== index))}>הסרה</button>
        </div>
      ))}
      <div className="line">
        <button type="button" onClick={() => onChange([...rows, Object.fromEntries(keys.map((k) => [k, ''])) as T])}>הוספה</button>
      </div>
    </fieldset>
  )
}
