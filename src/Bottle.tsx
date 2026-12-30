import { useId } from 'react'
import { LABEL, nameSize, ROUND } from './label.ts'

const wave = (y: number) => `M-10 ${y}Q90 ${y - 32} 187 ${y}T384 ${y}`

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
      <g clipPath={`url(#${id}clip)`}>
        {imageUrl ? (
          <image href={imageUrl} x="4" y="766" width="366" height="512" preserveAspectRatio="xMidYMid slice" />
        ) : (
          <LabelArt name={name} />
        )}
        {/* The photo's own paper shading, multiplied over the artwork so it looks printed */}
        <image href="/bottle-shade.webp" y="760" width="374" height="525" style={{ mixBlendMode: 'multiply' }} />
        <path d={LABEL} fill={`url(#${id}round)`} />
      </g>
    </svg>
  )
}

function LabelArt({ name }: { name: string }) {
  return (
    <>
      <path d={LABEL} fill="var(--sky)" />
      <circle cx="187" cy="1090" r="140" fill="var(--sun)" />
      <circle cx="187" cy="1090" r="96" fill="var(--cream)" />
      <path d="M0 1090H374V1290H0Z" fill="var(--sea)" />
      <path d={wave(1128) + wave(1166) + wave(1204)} stroke="var(--sky)" strokeWidth="9" fill="none" />
      <text className="label-name" x="187" y="915" fontSize={nameSize(name)}>{name}</text>
      <text className="label-brand" x="187" y="1252" direction="ltr">AVRUX BREWERY</text>
    </>
  )
}
