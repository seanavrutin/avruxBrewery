import { useId } from 'react'

const LABEL = 'M4 767Q187 773 370 767V1269Q187 1279 4 1269Z'
const wave = (y: number) => `M-10 ${y}Q90 ${y - 32} 187 ${y}T384 ${y}`

/** Karantina glyphs are about 0.4em wide, so long names shrink to fit the label. */
const nameSize = (name: string) => Math.min(168, 340 / (0.4 * Math.max(1, name.length)))

type Props = { name: string; imageUrl: string }

/** A photographed bottle wearing the beer's label: the exported Canva image, or drawn art when there is none. */
export function Bottle({ name, imageUrl }: Props) {
  const id = useId()
  return (
    <svg className="bottle" viewBox="0 0 374 1500" role="img" aria-label={`בקבוק של ${name}`}>
      <defs>
        <clipPath id={`${id}clip`}>
          <path d={LABEL} />
        </clipPath>
        <linearGradient id={`${id}round`}>
          <stop offset="0" stopOpacity=".34" />
          <stop offset=".16" stopOpacity=".05" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".12" />
          <stop offset=".5" stopOpacity="0" />
          <stop offset=".84" stopOpacity=".06" />
          <stop offset="1" stopOpacity=".36" />
        </linearGradient>
      </defs>
      <image href="/bottle.webp" width="374" height="1500" />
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
