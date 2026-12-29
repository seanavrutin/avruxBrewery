/** A bottle wearing the beer's label: the exported Canva image, or its name when there is none. */
export function Bottle({ name, style, imageUrl }: { name: string; style: string; imageUrl: string }) {
  return (
    <div className="bottle">
      <svg viewBox="0 0 200 560" aria-hidden="true">
        <path
          d="M76 22h48v112c0 46 56 62 56 128v268a22 22 0 0 1-22 22H42a22 22 0 0 1-22-22V262c0-66 56-82 56-128z"
          fill="#6b3410"
        />
        <path d="M38 268c0-44 30-62 44-92v340H54a16 16 0 0 1-16-16z" fill="#fff" opacity=".13" />
        <path d="M70 8h60v28H70z" fill="#f0a31c" />
      </svg>
      <div className="bottle-label">
        {imageUrl ? (
          <img src={imageUrl} alt={`התווית של ${name}`} />
        ) : (
          <>
            <strong>{name}</strong>
            <span>{style}</span>
          </>
        )}
      </div>
    </div>
  )
}
