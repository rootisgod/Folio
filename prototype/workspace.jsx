import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { useLibrary, colors } from './ui.jsx'
import { count, fold } from './catalogue.js'

// An additive restore imports references only. Preferences, artwork, and the library
// are separate so a backup can safely follow its owner to another export.
function backup(workspace) {
  const content = { format: 'folio-rooms-v1', projects: workspace.projects, desk: workspace.desk }
  const file = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'Folio-rooms-' + new Date().toISOString().slice(0, 10) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function checkedIds(ids) {
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && /^[\w.-]+:[\w.:-]+$/.test(id)))
    throw Error()
  return [...new Set(ids)]
}
function merge(data, workspace) {
  if (data?.format !== 'folio-rooms-v1' || !Array.isArray(data.projects)) throw Error()
  const projects = [...workspace.projects]
  const desk = [...new Set([...workspace.desk, ...checkedIds(data.desk)])]
  for (const p of data.projects) {
    if (typeof p?.name !== 'string' || !p.name.trim() || p.name.length > 64 || typeof p.desc !== 'string')
      throw Error()
    const name = p.name.trim()
    const ids = checkedIds(p.ids)
    const index = projects.findIndex((r) => fold(r.name) === fold(name))
    if (index >= 0) {
      const current = projects[index]
      projects[index] = { ...current, ids: [...new Set([...current.ids, ...ids])] }
    } else {
      projects.push({
        id: 'project-' + crypto.randomUUID(),
        name,
        desc: p.desc.slice(0, 180),
        ids,
        color: colors.includes(p.color) ? p.color : colors[0],
      })
    }
  }
  return { projects, desk }
}
export function Transfer() {
  const { workspace, modify } = useLibrary()
  const input = useRef()
  const [preview, setPreview] = useState(null)
  const [status, setStatus] = useState('')
  async function read(file) {
    if (!file) return
    setStatus('')
    setPreview(null)
    try {
      if (file.size > 12 * 1024 * 1024) throw Error()
      const data = JSON.parse(await file.text())
      setPreview(merge(data, workspace))
    } catch {
      setStatus('Choose a valid Folio rooms JSON file. No changes made.')
    }
  }
  return (
    <div className="transfer">
      <b>Rooms and study desk</b>
      <p className="muted">
        Keep a backup of room names, descriptions and saved book IDs. Library files and spine photos are
        separate.
      </p>
      {!preview ? (
        <div className="controls">
          <button className="btn light" onClick={() => backup(workspace)}>
            <Download />
            Save backup
          </button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              read(e.target.files[0])
              e.target.value = ''
            }}
          />
          <button className="btn light" onClick={() => input.current.click()}>
            <Upload />
            Restore
          </button>
        </div>
      ) : (
        <>
          <p>
            Merge rooms with the same name and keep current books? You’ll have{' '}
            {count(preview.projects.length, 'room')} and {count(preview.desk.length)} on your desk.
          </p>
          <div className="controls">
            <button
              className="btn"
              onClick={() => {
                modify(preview)
                setPreview(null)
                setStatus('Rooms and desk merged.')
              }}
            >
              Merge backup
            </button>
            <button className="btn light" onClick={() => setPreview(null)}>
              Cancel
            </button>
          </div>
        </>
      )}
      {status && (
        <p className="muted" role="status">
          {status}
        </p>
      )}
    </div>
  )
}
