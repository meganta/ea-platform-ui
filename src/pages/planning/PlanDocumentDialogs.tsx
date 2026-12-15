import { ReactElement, useEffect, useMemo, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { DOCUMENT_KINDS, PlanDocument, PlanLibraryApi, docTitle, fill, longDate, saveBlob, uploadForm } from './planLibraryModel'

const day = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '')

/** Reads a document in the tool: its page pictures when it has them, else the text of each slide. */
export function DocumentViewer({ api, doc, onClose }: { api: PlanLibraryApi; doc: PlanDocument; onClose: () => void }) {
  const { t, isAR } = useLang()
  const [outline, setOutline] = useState<{ pages: Array<{ n: number; title: string; text: string }>; previewCount: number } | null>(null)
  const [page, setPage] = useState(1)
  const [image, setImage] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api.outline(doc.id).then(o => { if (live) setOutline(o) }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [api, doc.id])

  const pictures = outline?.previewCount || 0
  useEffect(() => {
    if (!pictures) return
    let live = true
    let url: string | null = null
    setImage(null)
    api.page(doc.id, page).then(b => { if (!live) return; url = URL.createObjectURL(b); setImage(url) }).catch(e => { if (live) setError(e.message) })
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [api, doc.id, page, pictures])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (!pictures) return
      const forward = isAR ? 'ArrowLeft' : 'ArrowRight'
      const back = isAR ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === forward) setPage(p => Math.min(pictures, p + 1))
      if (e.key === back) setPage(p => Math.max(1, p - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pictures, isAR, onClose])

  const download = async () => saveBlob(await api.file(doc.id), doc.fileName)
  const date = longDate(doc.issuedAt || doc.approvedAt, isAR)

  return (
    <div className="pl-overlay" role="dialog" aria-modal="true" aria-label={docTitle(doc, isAR)} onClick={onClose}>
      <div className="pl-viewer" dir={isAR ? 'rtl' : 'ltr'} onClick={e => e.stopPropagation()}>
        <div className="pl-viewer-head">
          <div style={{ minWidth: 0 }}>
            <div className="pl-viewer-title">{docTitle(doc, isAR)}</div>
            <div className="pl-muted">{t(`planlib.kind.${doc.kind}`)}{date ? ` · ${date}` : ''}{doc.version ? ` · ${doc.version}` : ''}</div>
          </div>
          <div className="pl-actions">
            <button className="pl-btn" onClick={download}>⬇ {t('planlib.download')}</button>
            <button className="pl-btn" onClick={onClose}>{t('planlib.viewer.close')}</button>
          </div>
        </div>
        {error && <div className="pl-error">{error}</div>}
        {!outline && !error && <div className="pl-muted" style={{ padding: 24 }}>{t('planlib.viewer.loading')}</div>}
        {outline && pictures > 0 && (
          <div className="pl-pages">
            <div className="pl-page-frame">{image ? <img src={image} alt={fill(t('planlib.viewer.page'), { n: page, total: pictures })} /> : <span className="pl-muted">{t('planlib.viewer.loading')}</span>}</div>
            <div className="pl-page-nav">
              <button className="pl-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>{t('planlib.viewer.prev')}</button>
              <span>{fill(t('planlib.viewer.page'), { n: page, total: pictures })}</span>
              <button className="pl-btn" disabled={page >= pictures} onClick={() => setPage(p => p + 1)}>{t('planlib.viewer.next')}</button>
            </div>
            {outline.pages[page - 1]?.title && <div className="pl-muted" style={{ textAlign: 'center' }}>{outline.pages[page - 1].title}</div>}
          </div>
        )}
        {outline && !pictures && outline.pages.length > 0 && (
          <div className="pl-outline">
            <div className="pl-muted">{t('planlib.viewer.text_only')}</div>
            {outline.pages.map(p => (
              <section key={p.n} className="pl-outline-page">
                <div className="pl-outline-n">{p.n}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="pl-outline-title">{p.title}</div>
                  {p.text && <div className="pl-outline-text">{p.text}</div>}
                </div>
              </section>
            ))}
          </div>
        )}
        {outline && !pictures && !outline.pages.length && <div className="pl-muted" style={{ padding: 24 }}>{t('planlib.viewer.nothing')}</div>}
        <div className="pl-muted pl-viewer-foot">{fill(t('planlib.viewer.added'), { date: longDate(doc.createdAt, isAR) })}</div>
      </div>
    </div>
  )
}

interface PlanOption { id: string; name: string }

/** Add a document (with its file) or edit its details. */
export function DocumentForm({ api, plans, doc, defaultPlanId, onClose, onSaved }: {
  api: PlanLibraryApi; plans: PlanOption[]; doc?: PlanDocument | null; defaultPlanId?: string | null; onClose: () => void; onSaved: () => void
}) {
  const { t, isAR } = useLang()
  const [file, setFile] = useState<File | null>(null)
  const [form, setForm] = useState(() => ({
    title: doc?.title || '', titleAr: doc?.titleAr || '', kind: doc?.kind || 'PLAN', planId: doc?.planId ?? defaultPlanId ?? '',
    relatedPlanIds: doc?.relatedPlanIds || [], year: doc?.year ? String(doc.year) : '', periodLabel: doc?.periodLabel || '',
    version: doc?.version || '', language: doc?.language || (isAR ? 'AR' : 'EN'), issuedAt: day(doc?.issuedAt), approvedAt: day(doc?.approvedAt),
    approvedBy: doc?.approvedBy || '', preparedBy: doc?.preparedBy || '', achievementPct: doc?.achievementPct ?? '', summary: doc?.summary || '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }))
  const others = useMemo(() => plans.filter(p => p.id !== form.planId), [plans, form.planId])

  const save = async () => {
    setError('')
    if (!doc && !file) { setError(t('planlib.form.need_file')); return }
    setSaving(true)
    try {
      const fields: Record<string, unknown> = { ...form, achievementPct: form.achievementPct === '' ? null : Number(form.achievementPct), year: form.year ? Number(form.year) : undefined }
      if (doc) {
        const body: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(fields)) if (v !== undefined) body[k] = v === '' ? null : v
        body.planId = form.planId || null
        if (!body.title) delete body.title
        await api.update(doc.id, body)
      } else {
        await api.upload(uploadForm(file!, { ...fields, achievementPct: fields.achievementPct ?? undefined }))
      }
      onSaved()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const field = (id: string, label: string, input: ReactElement) => (
    <div className="pl-field"><label htmlFor={id}>{label}</label>{input}</div>
  )

  return (
    <div className="pl-overlay" role="dialog" aria-modal="true" aria-label={t(doc ? 'planlib.form.edit_title' : 'planlib.form.add_title')} onClick={onClose}>
      <div className="pl-form" dir={isAR ? 'rtl' : 'ltr'} onClick={e => e.stopPropagation()}>
        <h3>{t(doc ? 'planlib.form.edit_title' : 'planlib.form.add_title')}</h3>
        {!doc && field('pl-file', t('planlib.form.file'), <input id="pl-file" type="file" accept=".pptx,.ppt,.potx,.pdf,.docx,.doc,.xlsx,.xls,.csv" onChange={e => setFile(e.target.files?.[0] || null)} />)}
        <div className="pl-grid2">
          {field('pl-title', t('planlib.form.title'), <input id="pl-title" value={form.title} onChange={e => set('title', e.target.value)} />)}
          {field('pl-kind', t('planlib.form.kind'), <select id="pl-kind" value={form.kind} onChange={e => set('kind', e.target.value)}>{DOCUMENT_KINDS.map(k => <option key={k} value={k}>{t(`planlib.kind.${k}`)}</option>)}</select>)}
          {field('pl-plan', t('planlib.form.plan'), <select id="pl-plan" value={form.planId} onChange={e => set('planId', e.target.value)}><option value="">{t('planlib.form.no_plan')}</option>{plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>)}
          {field('pl-year', t('planlib.year'), <input id="pl-year" type="number" min={2000} max={2100} value={form.year} onChange={e => set('year', e.target.value)} />)}
          {field('pl-issued', t('planlib.issued'), <input id="pl-issued" type="date" value={form.issuedAt} onChange={e => set('issuedAt', e.target.value)} />)}
          {field('pl-approved', t('planlib.approved'), <input id="pl-approved" type="date" value={form.approvedAt} onChange={e => set('approvedAt', e.target.value)} />)}
          {field('pl-approved-by', t('planlib.approved_by'), <input id="pl-approved-by" value={form.approvedBy} onChange={e => set('approvedBy', e.target.value)} />)}
          {field('pl-prepared-by', t('planlib.prepared_by'), <input id="pl-prepared-by" value={form.preparedBy} onChange={e => set('preparedBy', e.target.value)} />)}
          {field('pl-version', t('planlib.version'), <input id="pl-version" value={form.version} onChange={e => set('version', e.target.value)} />)}
          {field('pl-period', t('planlib.period'), <input id="pl-period" value={form.periodLabel} onChange={e => set('periodLabel', e.target.value)} />)}
          {field('pl-lang', t('planlib.form.language'), <select id="pl-lang" value={form.language} onChange={e => set('language', e.target.value)}><option value="AR">العربية</option><option value="EN">English</option></select>)}
          {field('pl-pct', t('planlib.form.achievement'), <input id="pl-pct" type="number" min={0} max={100} value={form.achievementPct} onChange={e => set('achievementPct', e.target.value)} />)}
        </div>
        <div className="pl-muted" style={{ margin: '4px 0 10px' }}>{t('planlib.form.dates_help')}</div>
        {others.length > 0 && (
          <fieldset className="pl-related">
            <legend>{t('planlib.form.related')} <HelpTip text={t('planlib.form.related_help')} /></legend>
            {others.map(p => (
              <label key={p.id} className="pl-check">
                <input type="checkbox" checked={form.relatedPlanIds.includes(p.id)} onChange={e => set('relatedPlanIds', e.target.checked ? [...form.relatedPlanIds, p.id] : form.relatedPlanIds.filter(id => id !== p.id))} />
                {p.name}
              </label>
            ))}
          </fieldset>
        )}
        {field('pl-summary', t('planlib.form.summary'), <textarea id="pl-summary" rows={3} value={form.summary} onChange={e => set('summary', e.target.value)} />)}
        {error && <div className="pl-error">{error}</div>}
        <div className="pl-actions" style={{ justifyContent: 'flex-end' }}>
          <button className="pl-btn" onClick={onClose}>{t('planlib.form.cancel')}</button>
          <button className="pl-btn pl-primary" disabled={saving} onClick={save}>{t(saving ? 'planlib.form.saving' : 'planlib.form.save')}</button>
        </div>
      </div>
    </div>
  )
}
