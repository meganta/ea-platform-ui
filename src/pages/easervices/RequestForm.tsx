import { useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { EaService, PRIORITIES, Priority, RequestDetail, WorkflowInput, easvcApi, label, nm } from './easvcApi'
import { ErrorBox, MAX_FILE, fill } from './shared'

/** Typed fields for a step's inputs (shared by the request form and the step form). */
export function InputFields({ inputs, values, files, onValue, onFile, idPrefix }: {
  inputs: WorkflowInput[]; values: Record<string, string>; files: Record<string, File | null>
  onValue: (k: string, v: string) => void; onFile: (k: string, f: File | null) => void; idPrefix: string
}) {
  const { t, isAR } = useLang()
  return (
    <>
      {inputs.map(i => {
        const id = `${idPrefix}-${i.key}`
        const text = `${label(i, isAR)} (${i.required ? t('es.required') : t('es.optional')})`
        return (
          <div className={`form-group ${i.type === 'LONG_TEXT' || i.type === 'FILE' ? 'es-wide' : ''}`} key={i.key}>
            <label className="form-label" htmlFor={id}>{text}</label>
            {i.type === 'FILE' ? (
              <input id={id} type="file" className="form-input" onChange={e => onFile(i.key, e.target.files?.[0] || null)} />
            ) : i.type === 'LONG_TEXT' ? (
              <textarea id={id} className="form-input" rows={3} value={values[i.key] || ''} onChange={e => onValue(i.key, e.target.value)} />
            ) : (
              <input id={id} className="form-input" type={i.type === 'NUMBER' ? 'number' : i.type === 'DATE' ? 'date' : 'text'} value={values[i.key] || ''} onChange={e => onValue(i.key, e.target.value)} />
            )}
            {i.type === 'FILE' && files[i.key] && <div className="es-dim">{files[i.key]!.name}</div>}
          </div>
        )
      })}
    </>
  )
}

export function filesList(files: Record<string, File | null>) {
  return Object.entries(files).filter(([, f]) => !!f).map(([key, file]) => ({ key, file: file as File }))
}

export default function RequestForm({ service, onCancel, onCreated }: { service: EaService; onCancel: () => void; onCreated: (r: RequestDetail) => void }) {
  const { t, isAR } = useLang()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<Priority>('MEDIUM')
  const [values, setValues] = useState<Record<string, string>>({})
  const [files, setFiles] = useState<Record<string, File | null>>({})
  const [behalf, setBehalf] = useState(false)
  const [who, setWho] = useState({ name: '', organization: '', email: '', phone: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const big = filesList(files).find(f => f.file.size > MAX_FILE)
    if (big) { setError(new Error(fill(t('es.file_too_big'), { name: big.file.name }))); return }
    setBusy(true); setError(null)
    try {
      const r = await easvcApi.create({ serviceId: service.id, title, description, priority, values, onBehalfOf: behalf ? who : null }, filesList(files))
      onCreated(r)
    } catch (err) { setError(err) } finally { setBusy(false) }
  }

  return (
    <div className="es-modal" role="dialog" aria-modal="true" aria-labelledby="es-new-title">
      <form className="es-card es-form" onSubmit={submit}>
        <h2 id="es-new-title" className="es-wide">{fill(t('es.new_title'), { service: `${service.code} · ${nm(service, isAR)}` })}</h2>
        <div className="form-group es-wide">
          <label className="form-label" htmlFor="es-title">{t('es.field.title')}</label>
          <input id="es-title" className="form-input" required minLength={3} maxLength={300} placeholder={t('es.field.title_ph')} value={title} onChange={e => setTitle(e.target.value)} />
        </div>
        <div className="form-group es-wide">
          <label className="form-label" htmlFor="es-description">{t('es.field.description')}</label>
          <textarea id="es-description" className="form-input" rows={4} placeholder={t('es.field.description_ph')} value={description} onChange={e => setDescription(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="es-priority">{t('es.field.priority')}</label>
          <select id="es-priority" className="form-input" value={priority} onChange={e => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map(p => <option key={p} value={p}>{t(`es.priority.${p}`)}</option>)}
          </select>
        </div>
        <InputFields inputs={service.openingInputs} values={values} files={files} idPrefix="es-open"
          onValue={(k, v) => setValues(x => ({ ...x, [k]: v }))} onFile={(k, f) => setFiles(x => ({ ...x, [k]: f }))} />
        <div className="es-wide">
          <label className="es-check"><input id="es-behalf" type="checkbox" checked={behalf} onChange={e => setBehalf(e.target.checked)} /> {t('es.field.on_behalf')}</label>
        </div>
        {behalf && (['name', 'organization', 'email', 'phone'] as const).map(k => (
          <div className="form-group" key={k}>
            <label className="form-label" htmlFor={`es-behalf-${k}`}>{t(`es.field.on_behalf_${k === 'organization' ? 'org' : k}`)}</label>
            <input id={`es-behalf-${k}`} className="form-input" type={k === 'email' ? 'email' : 'text'} value={who[k]} onChange={e => setWho(w => ({ ...w, [k]: e.target.value }))} />
          </div>
        ))}
        <div className="es-wide"><ErrorBox error={error} t={t} /></div>
        <div className="es-row es-wide">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('es.submitting') : t('es.submit')}</button>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>{t('es.cancel')}</button>
        </div>
      </form>
    </div>
  )
}
