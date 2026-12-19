import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { Cycle, DeliverableFile, DeliverableKind, IMPACT_ACTIONS, Impact, KINDS, LinkedRequest, Options, RecordedImpact, TemplateInfo, admApi } from './admCyclesApi'
import { ErrorBox, ReadField, SectionCard, day, when } from './shared'
import type { TabProps } from './Workspace'

/** EA Services requests that ran or tracked the cycle; linking is allowed on a completed cycle (it changes no content). */
export function ServiceRequestsCard({ cycle, t, onCount }: { cycle: Cycle; t: (k: string) => string; onCount?: (n: number) => void }) {
  const { isAR } = useLang()
  const [rows, setRows] = useState<LinkedRequest[]>([])
  const [q, setQ] = useState('')
  const [found, setFound] = useState<LinkedRequest[]>([])
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { admApi.serviceRequests(cycle.id).then(r => setRows(Array.isArray(r) ? r : [])).catch(setErr) }, [cycle.id])
  useEffect(() => { onCount?.(rows.length) }, [rows, onCount])
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return }
    const h = setTimeout(() => { admApi.serviceRequestCandidates(cycle.id, q).then(setFound).catch(() => setFound([])) }, 300)
    return () => clearTimeout(h)
  }, [q, cycle.id])
  const link = async (ids: string[]) => {
    setBusy(true); setErr(null)
    try { setRows(await admApi.linkServiceRequests(cycle.id, ids)); setQ('') } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  const nameOf = (r: LinkedRequest) => (isAR ? r.serviceNameAr : r.serviceNameEn) || r.serviceCode
  return (
    <section className="ac-card" aria-labelledby="ac-req-title">
      <h3 id="ac-req-title" className="ac-card-title">{t('ac.req.title')}</h3>
      <p className="ac-muted">{t('ac.req.help')}</p>
      {cycle.canEdit && (
        <div className="ac-field ac-field-wide">
          <label htmlFor="ac-req-search" className="ac-label">{t('ac.req.search')}</label>
          <input id="ac-req-search" className="ac-input" value={q} disabled={busy} onChange={e => setQ(e.target.value)} />
          {found.length > 0 && (
            <ul className="ac-files">
              {found.filter(f => !rows.some(r => r.id === f.id)).map(f => (
                <li key={f.id}>
                  <button type="button" className="ac-btn ac-btn-link" disabled={busy} onClick={() => link([...rows.map(r => r.id), f.id])}>+ {f.number} · {f.title}</button>
                  <span className="ac-muted ac-small"> {f.serviceCode} · {isAR ? f.statusNameAr : f.statusNameEn}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {!rows.length ? <p className="ac-muted">{t('ac.req.none')}</p> : (
        <ul className="ac-files">
          {rows.map(r => (
            <li key={r.id}>
              <a href={`/ea-services?request=${encodeURIComponent(r.id)}`} title={t('ac.req.open')}>{r.number}</a> · {r.title}
              <span className="ac-muted ac-small"> · {r.serviceCode} {nameOf(r)} · {isAR ? r.statusNameAr : r.statusNameEn} · {t('ac.req.opened')} {day(r.createdAt)}{r.completedAt ? ` · ${t('ac.req.completed')} ${day(r.completedAt)}` : ''}</span>
              {cycle.canEdit && <button type="button" className="ac-btn ac-btn-link" disabled={busy} onClick={() => link(rows.filter(x => x.id !== r.id).map(x => x.id))}>{t('ac.req.unlink')}</button>}
            </li>
          ))}
        </ul>
      )}
      <ErrorBox error={err} t={t} />
    </section>
  )
}

/** Repository objects a cycle changes, recorded on the cycle (past cycles have no target state). */
function RecordedImpactCard({ cycle, canEdit, save, t, initial, onSaved }: TabProps & { initial: RecordedImpact[]; onSaved: () => void }) {
  const [rows, setRows] = useState<RecordedImpact[]>(initial)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Array<{ id: string; name: string; assetType: string; domain: string | null }>>([])
  useEffect(() => { setRows(initial) }, [initial])
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return }
    const h = setTimeout(() => { admApi.impactCandidates(cycle.id, q).then(setFound).catch(() => setFound([])) }, 300)
    return () => clearTimeout(h)
  }, [q, cycle.id])
  const set = (i: number, patch: Partial<RecordedImpact>) => setRows(r => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  return (
    <SectionCard title={t('ac.impact.recorded')} help={t('ac.impact.recorded_help')} canEdit={canEdit} t={t}
      onSave={async () => { await save('repositoryImpact', rows.map(r => ({ assetId: r.assetId, action: r.action, note: r.note }))); onSaved() }}>
      {canEdit && (
        <div className="ac-field ac-field-wide">
          <label htmlFor="ri-search" className="ac-label">{t('ac.impact.search')}</label>
          <input id="ri-search" className="ac-input" value={q} onChange={e => setQ(e.target.value)} />
          {found.length > 0 && (
            <ul className="ac-files">
              {found.filter(f => !rows.some(r => r.assetId === f.id)).map(f => (
                <li key={f.id}>
                  <button type="button" className="ac-btn ac-btn-link" onClick={() => { setRows(r => [...r, { assetId: f.id, name: f.name, type: f.assetType, domain: f.domain || '', action: 'MODIFY', note: '' }]); setQ('') }}>+ {f.name}</button>
                  <span className="ac-muted ac-small"> {f.assetType} · {f.domain || ''}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {!rows.length && <p className="ac-muted">{t('ac.no_rows')}</p>}
      {rows.map((r, i) => (
        <div key={r.assetId} className="ac-row">
          <div className="ac-row-fields">
            <div className="ac-field"><span className="ac-label">{r.type} · {r.domain}</span><strong>{r.name}</strong></div>
            {!canEdit ? <><ReadField label={t('ac.f.action')} value={t(`ac.action.${r.action}`)} /><ReadField wide label={t('ac.file_note')} value={r.note} /></> : <>
            <div className="ac-field">
              <label htmlFor={`ri-${i}-a`} className="ac-label">{t('ac.f.action')}</label>
              <select id={`ri-${i}-a`} className="ac-input" value={r.action} disabled={!canEdit} onChange={e => set(i, { action: e.target.value })}>
                {IMPACT_ACTIONS.map(a => <option key={a} value={a}>{t(`ac.action.${a}`)}</option>)}
              </select>
            </div>
            <div className="ac-field ac-field-wide">
              <label htmlFor={`ri-${i}-n`} className="ac-label">{t('ac.file_note')}</label>
              <input id={`ri-${i}-n`} className="ac-input" value={r.note} disabled={!canEdit} onChange={e => set(i, { note: e.target.value })} />
            </div>
            </>}
          </div>
          {canEdit && <button type="button" className="ac-btn ac-btn-link" onClick={() => setRows(x => x.filter((_, k) => k !== i))}>{t('ac.remove')}</button>}
        </div>
      ))}
    </SectionCard>
  )
}

export function ImpactTab(props: TabProps & { options: Options | null }) {
  const { cycle, t } = props
  const [impact, setImpact] = useState<Impact | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const load = useCallback(() => { admApi.impact(cycle.id).then(setImpact).catch(setErr) }, [cycle.id])
  useEffect(() => { load() }, [load])
  if (err) return <ErrorBox error={err} t={t} />
  if (!impact) return <p>{t('ac.loading')}</p>
  const table = (heads: string[], rows: Array<Array<string | number>>) => (
    <div className="ac-table-wrap"><table className="ac-table">
      <thead><tr>{heads.map(h => <th key={h} scope="col">{t(`ac.f.${h}`)}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>) : <tr><td colSpan={heads.length} className="ac-muted">{t('ac.no_rows')}</td></tr>}</tbody>
    </table></div>
  )
  return (
    <>
      <p>{t('ac.impact.scenario')}: <strong>{impact.scenario?.name || t('ac.no_scenario')}</strong> · {t(`ac.impact.source.${impact.source || 'NONE'}`)}</p>
      <RecordedImpactCard {...props} initial={impact.recorded || []} onSaved={load} />
      {impact.source === 'NONE' ? <p className="ac-note">{t('ac.impact.no_scenario')}</p> : (
        <>
          <div className="ac-tiles">
            <div className="ac-tile"><div className="ac-tile-n">{impact.metaModel.length}</div><div>{t('ac.impact.types')}</div></div>
            <div className="ac-tile"><div className="ac-tile-n">{impact.content.length}</div><div>{t('ac.impact.objects')}</div></div>
            <div className="ac-tile"><div className="ac-tile-n">{impact.links.length}</div><div>{t('ac.impact.links')}</div></div>
          </div>
          <SectionCard title={t('ac.impact.meta')} canEdit={false} t={t}>{table(['type', 'domain', 'objects', 'actions'], impact.metaModel.map(m => [m.type, m.domain, m.objects, m.actions]))}
            {table(['relationship', 'links'], impact.relationshipTypes.map(r => [r.type, r.links]))}</SectionCard>
          <SectionCard title={t('ac.impact.content')} canEdit={false} t={t}>{table(['name', 'type', 'domain', 'action', 'impactNote'], impact.content.map(c => [c.name, c.type, c.domain, t(`ac.action.${c.action}`), c.note || '']))}
            {table(['source', 'relationship', 'targetObject', 'action'], impact.links.map(l => [l.source, l.type, l.target, t(`ac.action.${l.action}`)]))}</SectionCard>
        </>
      )}
    </>
  )
}

const fileDate = (f: DeliverableFile) => (f.origin === 'ORIGINAL' ? f.issuedAt || f.generatedAt : f.generatedAt) || ''
/** The version that counts: the latest file the organization issued, else the latest generated one; the rest is history. */
export function currentAndHistory(files: DeliverableFile[]) {
  const sorted = [...files].sort((a, b) => fileDate(b).localeCompare(fileDate(a)) || b.version - a.version)
  const current = sorted.find(f => f.origin === 'ORIGINAL') || sorted[0] || null
  return { current, history: sorted.filter(f => f !== current) }
}

function FileLine({ f, cycleId, t, onError, showVersion = true }: { f: DeliverableFile; cycleId: string; t: (k: string) => string; onError: (e: unknown) => void; showVersion?: boolean }) {
  return (
    <>
      <button type="button" className="ac-btn ac-btn-link ac-fname" title={f.fileName} onClick={() => admApi.download(cycleId, f).catch(onError)}><bdi dir="ltr">{f.fileName}</bdi></button>
      <span className={`ac-badge ${f.origin === 'ORIGINAL' ? 'ac-badge-original' : ''}`}>{f.origin === 'ORIGINAL' ? t('ac.original') : t('ac.generated')}</span>
      <span className="ac-muted ac-small"> {showVersion && f.kind !== 'SUPPORTING' ? `v${f.version} · ` : ''}{f.origin === 'ORIGINAL' ? `${t('ac.issued')} ${day(f.issuedAt)}` : when(f.generatedAt)}{f.generatedBy && f.origin !== 'ORIGINAL' ? ` · ${f.generatedBy}` : ''}</span>
      {f.note && <div className="ac-file-note" dir="auto" title={f.note}>{f.note}</div>}
    </>
  )
}

/** The current version of one deliverable with its earlier versions folded away. */
function Versions({ files, cycleId, t, onError }: { files: DeliverableFile[]; cycleId: string; t: (k: string) => string; onError: (e: unknown) => void }) {
  const { current, history } = currentAndHistory(files)
  if (!current) return <p className="ac-muted ac-small">{t('ac.no_versions')}</p>
  return (
    <>
      <div className="ac-current"><div className="ac-label">{t('ac.current_version')}</div><FileLine f={current} cycleId={cycleId} t={t} onError={onError} /></div>
      {history.length > 0 && (
        <details className="ac-history">
          <summary>{t('ac.history')} ({history.length})</summary>
          <ul className="ac-files">{history.map(f => <li key={f.id}><FileLine f={f} cycleId={cycleId} t={t} onError={onError} /></li>)}</ul>
        </details>
      )}
    </>
  )
}

/** Adds a file the organization issued itself to one deliverable (or as a supporting document). */
function AddOriginal({ cycle, kind, t, onAdded, onError }: { cycle: Cycle; kind: string; t: (k: string) => string; onAdded: (f: DeliverableFile) => void; onError: (e: unknown) => void }) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [issuedAt, setIssuedAt] = useState('')
  const [domain, setDomain] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const idp = `orig-${kind}`
  if (!open) return <button type="button" className="ac-btn ac-btn-link" onClick={() => setOpen(true)}>+ {t('ac.add_original')}</button>
  const save = async () => {
    if (!file) return
    setBusy(true)
    try { onAdded(await admApi.uploadOriginal(cycle.id, kind, file, { issuedAt, domain, note })); setOpen(false); setFile(null) } catch (e) { onError(e) } finally { setBusy(false) }
  }
  return (
    <div className="ac-row-fields">
      <div className="ac-field"><label htmlFor={`${idp}-file`} className="ac-label">{t('ac.file')}</label><input id={`${idp}-file`} type="file" accept=".pptx,.docx,.xlsx,.pdf" onChange={e => setFile(e.target.files?.[0] || null)} /></div>
      <div className="ac-field"><label htmlFor={`${idp}-date`} className="ac-label">{t('ac.issued')}</label><input id={`${idp}-date`} type="date" className="ac-input" value={issuedAt} onChange={e => setIssuedAt(e.target.value)} /></div>
      <div className="ac-field"><label htmlFor={`${idp}-dom`} className="ac-label">{t('ac.f.domain')}</label>
        <select id={`${idp}-dom`} className="ac-input" value={domain} onChange={e => setDomain(e.target.value)}><option value="">—</option>{cycle.domains.map(d => <option key={d} value={d}>{t(`ac.domain.${d}`)}</option>)}</select></div>
      <div className="ac-field"><label htmlFor={`${idp}-note`} className="ac-label">{t('ac.file_note')}</label><input id={`${idp}-note`} className="ac-input" value={note} onChange={e => setNote(e.target.value)} /></div>
      <div className="ac-actions"><button type="button" className="ac-btn ac-btn-primary" disabled={!file || busy} onClick={save}>{busy ? t('ac.saving') : t('ac.save')}</button><button type="button" className="ac-btn" onClick={() => setOpen(false)}>{t('ac.cancel')}</button></div>
    </div>
  )
}

export function DeliverablesTab({ cycle, t, canGenerate }: TabProps & { canGenerate: boolean }) {
  const { isAR } = useLang()
  const [templates, setTemplates] = useState<TemplateInfo[]>([])
  const [files, setFiles] = useState<DeliverableFile[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => {
    admApi.templates().then(setTemplates).catch(setErr)
    admApi.deliverables(cycle.id).then(setFiles).catch(setErr)
  }, [cycle.id])
  const generate = async (kind: DeliverableKind, domain?: string) => {
    const key = `${kind}:${domain || ''}`
    setBusy(key); setErr(null)
    try { const f = await admApi.generate(cycle.id, kind, domain); setFiles(x => [f, ...(x || [])]); await admApi.download(cycle.id, f) } catch (e) { setErr(e) } finally { setBusy(null) }
  }
  const added = (f: DeliverableFile) => setFiles(x => [f, ...(x || [])])
  const all = files || []
  const supporting = all.filter(f => f.kind === 'SUPPORTING').sort((a, b) => fileDate(b).localeCompare(fileDate(a)))
  // Once the organization's own file is there (or the cycle is closed), generating is a draft from the template, not the main action.
  const genButton = (kind: DeliverableKind, mine: DeliverableFile[], tpl: TemplateInfo | undefined, domain?: string) => {
    const draft = cycle.status === 'COMPLETED' || mine.some(f => f.origin === 'ORIGINAL')
    const key = `${kind}:${domain || ''}`
    return (
      <button type="button" className={`ac-btn ${draft ? '' : 'ac-btn-primary'}`} disabled={!tpl?.template || busy !== null} onClick={() => generate(kind, domain)}>
        {busy === key ? t('ac.generating') : draft ? t('ac.generate_draft') : t('ac.generate')}
      </button>
    )
  }
  return (
    <>
      <ErrorBox error={err} t={t} />
      {!files && <p>{t('ac.loading')}</p>}
      <div className="ac-grid">
        {KINDS.map(k => {
          const tpl = templates.find(x => x.kind === k)
          const mine = all.filter(f => f.kind === k)
          const title = tpl ? (isAR ? tpl.nameAr : tpl.nameEn) : t(`ac.kind.${k}`)
          const head = (
            <>
              <h3 className="ac-card-title">{title}</h3>
              <div className="ac-muted ac-small">{t('ac.tpl.stage')} {tpl?.stage || ''} · {tpl?.format === 'PPTX' ? 'PowerPoint' : 'Word'}</div>
              {canGenerate && !tpl?.template && <p className="ac-warn-text ac-small">{t('ac.tpl.none_generate')}</p>}
            </>
          )
          if (k === 'DOMAIN') return (
            <section key={k} className="ac-card ac-card-wide">
              {head}
              <ul className="ac-domain-files">
                {cycle.domains.map(d => {
                  const own = mine.filter(f => f.domain === d)
                  return (
                    <li key={d} className="ac-domain-file">
                      <div className="ac-domain-name">{t(`ac.domain.${d}`)}</div>
                      <div className="ac-domain-versions"><Versions files={own} cycleId={cycle.id} t={t} onError={setErr} /></div>
                      {canGenerate && <div className="ac-domain-act">{genButton(k, own, tpl, d)}</div>}
                    </li>
                  )
                })}
              </ul>
              {mine.some(f => !f.domain || !cycle.domains.includes(f.domain as any)) && (
                <Versions files={mine.filter(f => !f.domain || !cycle.domains.includes(f.domain as any))} cycleId={cycle.id} t={t} onError={setErr} />
              )}
              {canGenerate && <AddOriginal cycle={cycle} kind={k} t={t} onAdded={added} onError={setErr} />}
            </section>
          )
          return (
            <section key={k} className="ac-card">
              {head}
              <Versions files={mine} cycleId={cycle.id} t={t} onError={setErr} />
              {canGenerate && <div className="ac-actions">{genButton(k, mine, tpl)}</div>}
              {canGenerate && <AddOriginal cycle={cycle} kind={k} t={t} onAdded={added} onError={setErr} />}
            </section>
          )
        })}
        <section className="ac-card">
          <h3 className="ac-card-title">{t('ac.kind.SUPPORTING')}</h3>
          <div className="ac-muted ac-small">{t('ac.supporting_help')}</div>
          {!supporting.length ? <p className="ac-muted ac-small">{t('ac.no_versions')}</p> : (
            <ul className="ac-files">{supporting.map(f => <li key={f.id}><FileLine f={f} cycleId={cycle.id} t={t} onError={setErr} showVersion={false} /></li>)}</ul>
          )}
          {canGenerate && <AddOriginal cycle={cycle} kind="SUPPORTING" t={t} onAdded={added} onError={setErr} />}
        </section>
      </div>
    </>
  )
}
