import { useEffect, useRef, useState, type FormEvent } from 'react'
import { beerFields, lookOf, type Beer, type BeerFields, type Sale } from '../../shared/schema.ts'
import { Bottle } from '../Bottle.tsx'
import { palette } from '../palette.ts'
import { Stage } from '../Stage.tsx'
import { ColourPicker } from './ColourPicker.tsx'
import { canva, save } from './firebase.ts'
import { Back, Hero, Icon, problems, SaveBar, type Act, type Collection } from './parts.tsx'
import { Recipe } from './Recipe.tsx'
import { leaveTo, setUnsaved } from './route.ts'
import { saleDetails } from './Sale.tsx'

const EMPTY: BeerFields = {
  name: '', style: '', description: '', batchLiters: null, abv: null, ibu: null, og: null, fg: null,
  brewDate: '', bottlingDate: '', ingredients: [], steps: [], notes: '', canvaUrl: '', labelImageUrl: '', links: [], ...lookOf({}),
}

export function Beers({ beers }: { beers: Collection<Beer> }) {
  return (
    <>
      <h1>הבירות שלי</h1>
      {beers.error && <p className="error" role="alert">{beers.error}</p>}
      {!beers.items && !beers.error && <p className="message">טוען…</p>}
      {beers.items?.length === 0 && <p className="nothing">עוד אין בירות. לחצו על + כדי להוסיף את הראשונה.</p>}
      <ul className="tiles">
        {beers.items?.map((beer) => (
          <li key={beer.id}>
            <a href={`#beers/${beer.id}`}>
              <span className="tile themed" style={palette(lookOf(beer))}><Bottle name={beer.name} imageUrl={beer.labelImageUrl} /></span>
              <strong><bdi>{beer.name}</bdi></strong>
              <span className="hint"><bdi>{[beer.style, beer.abv !== null && `${beer.abv}%`].filter(Boolean).join(' · ')}</bdi></span>
            </a>
          </li>
        ))}
      </ul>
      <a className="add-button" href="#beers/new" aria-label="בירה חדשה"><Icon name="plus" /></a>
    </>
  )
}

const PARTS = { details: 'פרטים', recipe: 'מתכון', page: 'עיצוב' }
type Part = keyof typeof PARTS

const LABELS: Record<string, string> = {
  name: 'שם', style: 'סגנון', description: 'תיאור', batchLiters: 'נפח', abv: 'אלכוהול', ibu: 'IBU', og: 'OG', fg: 'FG',
  brewDate: 'תאריך בישול', bottlingDate: 'תאריך בקבוק', ingredients: 'מרכיבים', steps: 'שלבים', notes: 'הערות',
  canvaUrl: 'קישור ל־Canva', labelImageUrl: 'תמונת התווית', links: 'קישורים נוספים', flavours: 'טעמים',
}
const PART_OF: Record<string, Part> = {
  ingredients: 'recipe', steps: 'recipe', notes: 'recipe',
  description: 'page', flavours: 'page', canvaUrl: 'page', labelImageUrl: 'page',
}

type TextKey = 'name' | 'style' | 'brewDate' | 'bottlingDate' | 'canvaUrl' | 'labelImageUrl'
type NumberKey = 'batchLiters' | 'abv' | 'ibu' | 'og' | 'fg'

export function BeerForm({ beer, sales, act }: { beer?: Beer; sales: Sale[]; act: Act }) {
  const [draft, setDraft] = useState<BeerFields>({ ...EMPTY, ...beer })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [changed, setChanged] = useState(false)
  const [part, setPart] = useState<Part>('details')
  const [editing, setEditing] = useState(!beer || !(beer.steps.length || beer.ingredients.length || beer.notes))
  const [importing, setImporting] = useState(false)
  const [canvaError, setCanvaError] = useState('')
  const lastImport = useRef(0)
  // Leaving the form drops a label still on its way
  useEffect(() => () => { lastImport.current++ }, [])
  const set = (changes: Partial<BeerFields>) => {
    setUnsaved(true)
    setChanged(true)
    setDraft((d) => ({ ...d, ...changes }))
  }

  /** Puts the design behind the link on the bottle. Only the latest link counts. */
  async function importLabel(url: string) {
    const current = ++lastImport.current
    const isDesign = /^https:\/\/(www\.canva\.com\/design|canva\.link)\/./.test(url)
    setCanvaError('')
    setImporting(isDesign)
    if (!isDesign) return
    try {
      const labelImageUrl = await canva('label', { url })
      if (current === lastImport.current) set({ labelImageUrl })
    } catch (e) {
      if (current === lastImport.current) setCanvaError((e as Error).message)
    }
    if (current === lastImport.current) setImporting(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    // parse() also drops id and timestamps, which save() manages
    const parsed = beerFields.safeParse({
      ...draft,
      steps: draft.steps.filter((s) => s.trim()),
      flavours: draft.flavours.filter((f) => f.trim()),
    })
    if (!parsed.success) {
      setPart(PART_OF[String(parsed.error.issues[0].path[0])] ?? 'details')
      return setError(problems(parsed.error, LABELS))
    }
    setError('')
    setBusy(true)
    const before = beer && JSON.stringify(saleDetails(beer))
    const details = beer && saleDetails({ ...beer, ...parsed.data })
    // Sales hold their own copy of these details; past sales keep theirs
    const selling = details && before !== JSON.stringify(details) ? sales.filter((s) => s.beerId === beer.id && s.status !== 'closed') : []
    const saved = await act(async () => {
      for (const sale of selling) await save('sales', sale.id, details!)
      await save('beers', beer?.id, parsed.data)
    }, selling.length ? 'נשמר, וגם דף המכירה עודכן' : 'הבירה נשמרה')
    setBusy(false)
    if (!saved) return
    setUnsaved(false)
    leaveTo('beers')
  }

  const text = (key: TextKey, label: string, type = 'text') => (
    <label>
      {label}
      <input type={type} placeholder={type === 'url' ? 'https://' : undefined} dir={type === 'url' ? 'ltr' : type === 'text' ? 'auto' : undefined} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  )
  const number = (key: NumberKey, label: string) => (
    <label>
      {label}
      <input type="number" inputMode="decimal" step="any" value={draft[key] ?? ''} onChange={(e) => set({ [key]: e.target.value === '' ? null : e.target.valueAsNumber })} />
    </label>
  )

  return (
    <form className="edit" noValidate onSubmit={submit}>
      <Hero look={draft} className={part === 'page' ? 'compact' : ''}>
        <Back to="beers" />
        <Stage name={draft.name} imageUrl={draft.labelImageUrl} sale={{ ...saleDetails(draft), bottleMl: 330 }} />
        <h1><bdi>{draft.name || 'בירה חדשה'}</bdi></h1>
      </Hero>
      <div className="parts">
        {(Object.keys(PARTS) as Part[]).map((key) => (
          <button key={key} type="button" aria-pressed={part === key} onClick={() => setPart(key)}>{PARTS[key]}</button>
        ))}
      </div>
      {part === 'details' && (
        <>
          <div className="group">
            {text('name', 'שם')}
            {text('style', 'סגנון')}
            {number('abv', 'אלכוהול %')}
          </div>
          {beer && (
            <div className="group">
              {sales.some((s) => s.beerId === beer.id && s.status !== 'closed')
                ? <a className="row accent" href="#sale">למכירה של הבירה הזו <Icon name="open" /></a>
                : <a className="row accent" href={`#sale/new/${beer.id}`}>מכירה חדשה לבירה הזו <Icon name="open" /></a>}
            </div>
          )}
          <h2>הבישול</h2>
          <div className="group">
            {text('brewDate', 'תאריך בישול', 'date')}
            {text('bottlingDate', 'תאריך בקבוק', 'date')}
            {number('batchLiters', 'ליטרים')}
            {number('og', 'OG')}
            {number('fg', 'FG')}
            {number('ibu', 'IBU')}
          </div>
          <Lines legend="קישורים" columns={{ label: 'שם', url: 'https://' }} rows={draft.links} onChange={(links) => set({ links })} />
        </>
      )}
      {part === 'recipe' && !editing && (
        <>
          <Recipe beer={draft} />
          <button type="button" className="button" onClick={() => setEditing(true)}>עריכת המתכון</button>
        </>
      )}
      {part === 'recipe' && editing && (
        <>
          <Lines
            legend="מרכיבים"
            columns={{ name: 'מרכיב', amount: 'כמות', timing: 'מתי' }}
            rows={draft.ingredients}
            onChange={(ingredients) => set({ ingredients })}
          />
          <h2>שלבים</h2>
          <div className="group">
            <textarea dir="auto" aria-label="שלבים" placeholder="שלב בכל שורה" value={draft.steps.join('\n')} onChange={(e) => set({ steps: e.target.value.split('\n') })} />
          </div>
          <p className="hint">שורה שמתחילה ב־# פותחת פרק, למשל "# יום 5: העלאת טמפרטורה". שורה שמתחילה ב־&gt; היא הסבר לשלב שמעליה. שעה בתחילת שורה, כמו 15:00, היא זמן בטיימר.</p>
          <h2>הערות</h2>
          <div className="group">
            <textarea dir="auto" aria-label="הערות" placeholder="איך יצא, מה לשנות בפעם הבאה" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
          <button type="button" className="button" onClick={() => setEditing(false)}>איך זה נראה</button>
        </>
      )}
      {part === 'page' && (
        <>
          <ColourPicker value={draft} onChange={set} />
          <h2>טעם</h2>
          <div className="group">
            <label>
              טעמים
              <input dir="auto" placeholder="מנגו, הדרים" value={draft.flavours.join(',')} onChange={(e) => set({ flavours: e.target.value.split(',') })} />
            </label>
          </div>
          <h2>תיאור</h2>
          <div className="group">
            <textarea dir="auto" aria-label="תיאור" placeholder="מה שהלקוחות יקראו בדף ההזמנה" value={draft.description} onChange={(e) => set({ description: e.target.value })} />
          </div>
          <h2>תווית</h2>
          <div className="group">
            <label>
              Canva
              <input
                type="url" dir="ltr" placeholder="קישור לעיצוב" value={draft.canvaUrl}
                onChange={(e) => {
                  const canvaUrl = e.target.value.trim()
                  set({ canvaUrl })
                  // A pasted link is complete; a typed one waits for the button
                  if ((e.nativeEvent as InputEvent).inputType === 'insertFromPaste') importLabel(canvaUrl)
                }}
              />
            </label>
            {draft.canvaUrl && <button type="button" className="row accent" disabled={importing} onClick={() => importLabel(draft.canvaUrl)}>{importing ? 'מביא את התווית…' : 'הבאת התווית מ־Canva'}</button>}
            {text('labelImageUrl', 'תמונה', 'url')}
            {beer?.canvaUrl && <a className="row" href={beer.canvaUrl} target="_blank" rel="noreferrer">פתיחת העיצוב ב־Canva <Icon name="open" /></a>}
          </div>
          {canvaError && <p className="error" role="alert">{canvaError} {canvaError.includes('הגדרות') && <a href="#settings">להגדרות</a>}</p>}
          <p className="hint">העמוד הראשון בעיצוב הופך לתווית. אחרי שינוי ב־Canva מביאים אותה שוב. תווית שלמה, 180 × 65 מ״מ, עוטפת את הבקבוק כשהחזית באמצע. לתמונה רגילה האתר מוסיף גב לבד.</p>
        </>
      )}
      <SaveBar shown={changed && !importing} busy={busy} error={error} />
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
      <legend><h2>{legend}</h2></legend>
      <div className="group">
      {rows.map((row, index) => (
        <div className={keys.length > 2 ? 'line three' : 'line'} key={index}>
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
          <button type="button" aria-label="הסרה" onClick={() => onChange(rows.filter((_, i) => i !== index))}><Icon name="remove" /></button>
        </div>
      ))}
      <button type="button" className="row accent" onClick={() => onChange([...rows, Object.fromEntries(keys.map((k) => [k, ''])) as T])}>הוספה <Icon name="plus" /></button>
      </div>
    </fieldset>
  )
}
