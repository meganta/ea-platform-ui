import { ReactNode, useState } from 'react'
import { ApiError } from './admCyclesApi'
import { AC_PROBLEMS } from './admCyclesStrings'

export type T = (k: string) => string
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ''))
export const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '—')
export const when = (iso: string | null | undefined) => (iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '—')

/** An API error with the server's list of problems (DGA checks, template checks). */
export function ErrorBox({ error, t }: { error: unknown; t: T }) {
  if (!error) return null
  const e = error as ApiError
  return (
    <div role="alert" className="ac-error">
      <div>{e.message || String(error)}</div>
      {e.problems?.length ? <ul className="ac-list">{e.problems.map((p, i) => <li key={i}>{AC_PROBLEMS.includes(p) ? t(`ac.problem.${p}`) : p}</li>)}</ul> : null}
    </div>
  )
}

/** A recorded value shown as text (read-only screens never show disabled inputs). */
export function ReadValue({ value }: { value: unknown }) {
  const text = value === null || value === undefined ? '' : String(value).trim()
  return text ? <div className="ac-read-value" dir="auto">{text}</div> : <div className="ac-read-value ac-read-empty">—</div>
}
export function ReadField({ label, value, wide }: { label: string; value: unknown; wide?: boolean }) {
  return (
    <div className={`ac-field ${wide ? 'ac-field-wide' : ''}`}>
      <span className="ac-label">{label}</span>
      <ReadValue value={value} />
    </div>
  )
}
/** A code or file name kept left-to-right inside Arabic text. */
export const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={className}>{children}</bdi>

export type Col = { key: string; type?: 'text' | 'textarea' | 'select' | 'number'; options?: Array<{ value: string; label: string }>; wide?: boolean; numeric?: boolean }

/** Rows of fields (one card per row, fields wrap on narrow screens). */
export function RowsEditor({ id, rows, cols, onChange, disabled, t, empty }: { id: string; rows: Array<Record<string, any>>; cols: Col[]; onChange: (rows: Array<Record<string, any>>) => void; disabled?: boolean; t: T; empty?: Record<string, any> }) {
  const set = (i: number, key: string, v: any) => onChange(rows.map((r, k) => (k === i ? { ...r, [key]: v } : r)))
  const blank = empty || Object.fromEntries(cols.map(c => [c.key, c.type === 'number' ? null : c.type === 'select' ? c.options?.[0]?.value ?? '' : '']))
  if (disabled) {
    const shown = (c: Col, v: unknown) => (c.type === 'select' ? c.options?.find(o => o.value === (v === null || v === undefined ? '' : String(v)))?.label ?? v : v)
    const filled = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== ''
    return (
      <div className="ac-rows">
        {!rows.length && <p className="ac-muted">{t('ac.no_rows')}</p>}
        {rows.map((r, i) => (
          <div key={i} className="ac-row ac-row-read">
            <span className="ac-row-no">{i + 1}</span>
            <dl className="ac-read-grid">
              {cols.filter(c => filled(r[c.key])).map(c => (
                <div key={c.key} className={`ac-read-item ${c.wide || c.type === 'textarea' ? 'ac-field-wide' : ''}`}>
                  <dt className="ac-label">{t(`ac.f.${c.key}`)}</dt>
                  <dd dir="auto">{String(shown(c, r[c.key]))}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="ac-rows">
      {!rows.length && <p className="ac-muted">{t('ac.no_rows')}</p>}
      {rows.map((r, i) => (
        <div key={i} className="ac-row">
          <span className="ac-row-no">{i + 1}</span>
          <div className="ac-row-fields">
            {cols.map(c => {
              const fid = `${id}-${i}-${c.key}`
              const v = r[c.key] ?? ''
              return (
                <div key={c.key} className={`ac-field ${c.wide || c.type === 'textarea' ? 'ac-field-wide' : ''}`}>
                  <label htmlFor={fid} className="ac-label">{t(`ac.f.${c.key}`)}</label>
                  {c.type === 'textarea' ? <textarea id={fid} className="ac-input" rows={3} value={v} disabled={disabled} onChange={e => set(i, c.key, e.target.value)} />
                    : c.type === 'select' ? (
                      <select id={fid} className="ac-input" value={v === null ? '' : String(v)} disabled={disabled} onChange={e => set(i, c.key, c.numeric ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)}>
                        {c.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : <input id={fid} className="ac-input" type={c.type === 'number' ? 'number' : 'text'} value={v === null ? '' : v} disabled={disabled} onChange={e => set(i, c.key, c.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)} />}
                </div>
              )
            })}
          </div>
          {!disabled && <button type="button" className="ac-btn ac-btn-link" onClick={() => onChange(rows.filter((_, k) => k !== i))} aria-label={`${t('ac.remove')} ${i + 1}`}>{t('ac.remove')}</button>}
        </div>
      ))}
      {!disabled && <button type="button" className="ac-btn" onClick={() => onChange([...rows, { ...blank }])}>+ {t('ac.add_row')}</button>}
    </div>
  )
}

/** A list of short lines (one per line). */
export function LinesEditor({ id, label, value, onChange, disabled, hint }: { id: string; label: string; value: string[]; onChange: (v: string[]) => void; disabled?: boolean; hint?: string }) {
  const [text, setText] = useState(value.join('\n'))
  if (disabled) return (
    <div className="ac-field ac-field-wide">
      <span className="ac-label">{label}</span>
      {value.length ? <ul className="ac-list" dir="auto">{value.map((x, i) => <li key={i}>{x}</li>)}</ul> : <ReadValue value="" />}
    </div>
  )
  return (
    <div className="ac-field ac-field-wide">
      <label htmlFor={id} className="ac-label">{label}</label>
      {hint && <div className="ac-hint">{hint}</div>}
      <textarea id={id} className="ac-input" rows={Math.min(10, Math.max(3, value.length + 1))} value={text} disabled={disabled}
        onChange={e => { setText(e.target.value); onChange(e.target.value.split('\n').map(x => x.trim()).filter(Boolean)) }} />
    </div>
  )
}

export function TextField({ id, label, value, onChange, disabled, rows = 4, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled?: boolean; rows?: number; hint?: string }) {
  if (disabled) return <ReadField label={label} value={value} wide />
  return (
    <div className="ac-field ac-field-wide">
      <label htmlFor={id} className="ac-label">{label}</label>
      {hint && <div className="ac-hint">{hint}</div>}
      {rows > 1 ? <textarea id={id} className="ac-input" rows={rows} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />
        : <input id={id} className="ac-input" value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />}
    </div>
  )
}

/** A card that edits one stored section and saves it on its own. */
export function SectionCard({ title, help, onSave, canEdit, t, children }: { title: string; help?: string; onSave?: () => Promise<unknown>; canEdit: boolean; t: T; children: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const save = async () => {
    if (!onSave) return
    setBusy(true); setErr(null); setMsg(null)
    try { await onSave(); setMsg(t('ac.saved')) } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  return (
    <section className="ac-card">
      <h3 className="ac-card-title">{title}</h3>
      {help && <p className="ac-muted">{help}</p>}
      {children}
      <ErrorBox error={err} t={t} />
      {onSave && canEdit && (
        <div className="ac-actions">
          <button type="button" className="ac-btn ac-btn-primary" disabled={busy} onClick={save}>{busy ? t('ac.saving') : t('ac.save')}</button>
          {msg && <span role="status" className="ac-ok">{msg}</span>}
        </div>
      )}
    </section>
  )
}
