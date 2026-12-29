import { useEffect, useState } from 'react'

let unsaved = false
/** Forms call this so that leaving with changes asks first. */
export const setUnsaved = (value: boolean) => { unsaved = value }

/** Leaves a form without keeping it in the history, so the phone's back button does not reopen it. */
export const leaveTo = (route: string) => location.replace(`#${route}`)

/** The admin page lives in the URL hash ("beers", "beers/<id>", "sale/new/<beer id>"), so refresh and the phone's back button work. */
export function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    let current = location.hash
    const onHashChange = () => {
      if (location.hash === current) return
      if (unsaved && !confirm('לצאת בלי לשמור את השינויים?')) return history.pushState(null, '', current)
      unsaved = false
      current = location.hash
      setHash(current)
      scrollTo(0, 0)
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => { if (unsaved) event.preventDefault() }
    addEventListener('hashchange', onHashChange)
    addEventListener('beforeunload', onBeforeUnload)
    return () => {
      removeEventListener('hashchange', onHashChange)
      removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [])
  const [tab, id, from] = hash.slice(1).split('/')
  return { tab, id, from }
}
