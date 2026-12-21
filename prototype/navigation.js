// Static file addresses can open a shelf or an individual resource. Local searches
// and project names stay out of addresses generated while browsing.
import { groupNames, rooms, scripture, discoveryLabel } from './catalogue.js'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const defaultGroup = (place) => (place === 'commentaries' ? 'series' : 'all')
function state(place = 'home', group = defaultGroup(place), extra = {}) {
  return { place, group, filters: {}, page: 0, q: '', focus: '', locate: '', context: false, ...extra }
}
function address(nav) {
  const { place, group, focus } = nav
  if (place === 'home') return '#home'
  if (place === 'map') return '#library-map'
  if (place === 'spines') return '#spines' + (focus ? '/' + encodeURIComponent(focus) : '')
  if (place === 'search') return '#search'
  const prefix = place === 'all' ? '' : place === 'desk' ? 'working-shelf/' : place + '/'
  return '#' + prefix + group + (focus ? '/' + encodeURIComponent(focus) : '')
}
function start(lib, projects) {
  const home = { nav: state(), dialog: null }
  try {
    const parts = location.hash.slice(1).split('/').map(decodeURIComponent)
    const [head, tail] = parts
    if (!head || head === 'home') return home
    if (head === 'library-map') return { nav: state('map'), dialog: null }
    if (head === 'spines') return { nav: state('spines', 'all', { focus: tail || '' }), dialog: null }
    if (head === 'refresh-spines') return { ...home, dialog: { type: 'refresh' } }
    if (head === 'book' && lib.byId.has(tail)) return { ...home, dialog: { type: 'book', id: tail } }
    if (['settings', 'import'].includes(head)) return { ...home, dialog: { type: head } }
    if (head === 'new-study-shelf' || head === 'new-room') {
      const subject = scripture.find(
        (s) => s.toLowerCase() === tail?.toLowerCase() && lib.books.some((b) => b.scriptures.includes(s))
      )
      return { ...home, dialog: { type: 'room', ids: [], subject, name: subject ? subject + ' study' : '' } }
    }
    if (head === 'search' && tail) return { nav: state('search', 'all', { q: tail }), dialog: null }
    // Existing bookmarks and saved project IDs still resolve to the same books.
    if (head === 'room') parts.shift()
    if (parts[0] === 'working-shelf') parts[0] = 'desk'
    const special =
      parts[0] === 'desk' || rooms.some((r) => r.id === parts[0]) || projects.some((p) => p.id === parts[0])
    const place = special ? parts.shift() : 'all'
    if (!special && !Object.hasOwn(groupNames, parts[0])) return home
    const group = Object.hasOwn(groupNames, parts[0]) ? parts.shift() : defaultGroup(place)
    const focus = parts[0] || ''
    const nav = state(place, group, { focus: group === 'discovery' ? discoveryLabel(focus) : focus })
    const dialog =
      parts[0] === 'add' && projects.some((p) => p.id === place && !p.rule)
        ? { type: 'add', id: place }
        : null
    return { nav, dialog }
  } catch {
    return home
  }
}
export function useBrowsing(lib, projects, sample) {
  const [session] = useState(() => crypto.randomUUID())
  const [initial] = useState(() => start(lib, projects))
  const [nav, setNav] = useState(initial.nav)
  const [dialog, setDialog] = useState(initial.dialog)
  const [depth, setDepth] = useState(0)
  const stack = useRef([]),
    returnTo = useRef()
  const currentProjects = useRef(projects)
  currentProjects.current = projects
  function saveEntry(next, level, y = 0, push = false) {
    try {
      history[push ? 'pushState' : 'replaceState'](
        { session, nav: next, depth: level, y },
        '',
        sample ? '#sample' : address(next)
      )
      return true
    } catch {
      return false
    }
  }
  function navigate(place, group, extra = {}) {
    const next = state(place, group, extra)
    const prior = { nav, y: scrollY, depth }
    stack.current = [...stack.current.slice(-24), prior]
    saveEntry(nav, depth, scrollY)
    saveEntry(next, depth + 1, 0, true)
    setDialog(null)
    setDepth(depth + 1)
    setNav(next)
    window.scrollTo(0, 0)
  }
  function amend(props, top) {
    setNav((prev) => ({ ...prev, ...props }))
    if (top) window.scrollTo(0, 0)
  }
  function restore(point) {
    const valid =
      point &&
      (!point.nav.place.startsWith('project-') ||
        currentProjects.current.some((p) => p.id === point.nav.place))
    setDialog(null)
    setNav(valid ? point.nav : state())
    setDepth(point?.depth || 0)
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, valid ? point.y : 0)))
  }
  function goBack() {
    if (depth > 0 && history.state?.session === session) history.back()
    else restore(stack.current.pop())
  }
  function clearQuery() {
    if (nav.place !== 'search') return
    if (depth > 0 && returnTo.current?.depth === depth - 1) goBack()
    else restore(returnTo.current)
  }
  function search(q) {
    if (!q) {
      clearQuery()
      return
    }
    if (nav.place !== 'search') {
      returnTo.current = { nav, y: scrollY, depth }
      navigate('search', 'all', { q })
    } else {
      setNav(state('search', 'all', { q }))
      window.scrollTo(0, 0)
    }
  }
  useLayoutEffect(() => {
    saveEntry(nav, depth, scrollY)
  }, [nav, depth])
  useEffect(() => {
    const scroll = history.scrollRestoration
    history.scrollRestoration = 'manual'
    function pop(event) {
      if (event.state?.session === session) restore(event.state)
      else {
        const entry = start(lib, currentProjects.current)
        restore(entry)
        setDialog(entry.dialog)
      }
    }
    window.addEventListener('popstate', pop)
    return () => {
      history.scrollRestoration = scroll
      window.removeEventListener('popstate', pop)
    }
  }, [lib])
  return { nav, navigate, amend, search, clearQuery, goBack, dialog, setDialog, canGoBack: depth > 0 }
}
