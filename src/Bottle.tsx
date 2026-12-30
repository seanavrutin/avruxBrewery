import { useId } from 'react'
import { LABEL, nameSize, ROUND, TALL } from './label.ts'

const wave = (y: number) => `M-252 ${y}Q-126 ${y - 32} 0 ${y}T252 ${y}`

/** The cap's outline on the photo. */
const CAP = 'M115 7Q124 3 185 2Q246 3 256 7Q264 11 267 20Q271 30 272 46L270 52.5Q186 37 101 52.5L99.5 46Q101 30 105 20Q108 11 115 7Z'

type Props = { name: string; imageUrl: string; photo?: string }

/** A photographed bottle wearing the beer's label: the exported Canva image, or drawn art when there is none. */
export function Bottle({ name, imageUrl, photo = '/bottle.webp' }: Props) {
  const id = useId()
  return (
    <svg className="bottle" viewBox="0 0 374 1500" role="img" aria-label={`בקבוק של ${name}`}>
      <defs>
        <clipPath id={`${id}clip`}>
          <path d={LABEL} />
        </clipPath>
        <linearGradient id={`${id}round`}>
          {ROUND.map(([at, colour, opacity]) => <stop key={at} offset={at} stopColor={colour} stopOpacity={opacity} />)}
        </linearGradient>
      </defs>
      <image href={photo} width="374" height="1500" />
      <path className="cap" d={CAP} />
      <g clipPath={`url(#${id}clip)`}>
        {imageUrl ? (
          <image href={imageUrl} x="4" y="823" width="366" height="395" preserveAspectRatio="xMidYMid slice" />
        ) : (
          <LabelArt name={name} />
        )}
        {/* The photo's own paper shading, multiplied over the artwork so it looks printed */}
        <image href="/bottle-shade.webp" y="816" width="374" height="408" style={{ mixBlendMode: 'multiply' }} />
        <path d={LABEL} fill={`url(#${id}round)`} />
      </g>
    </svg>
  )
}

function LabelArt({ name }: { name: string }) {
  return (
    <>
      <path d={LABEL} fill="var(--sky)" />
      <g transform={`translate(187 823) scale(${395 / TALL})`}>
        <circle cy="324" r="140" fill="var(--sun)" />
        <circle cy="324" r="96" fill="var(--cream)" />
        <path d="M-250 324H250V520H-250Z" fill="var(--sea)" />
        <path d={wave(362) + wave(400) + wave(438)} stroke="var(--sky)" strokeWidth="9" fill="none" />
        <text className="label-name" y="149" fontSize={nameSize(name)}>{name}</text>
        <text className="label-brand" y="486" direction="ltr">AVRUX BREWERY</text>
      </g>
    </>
  )
}
