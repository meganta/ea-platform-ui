import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { Cycle, DeliverableFile, DeliverableKind, IMPACT_ACTIONS, Impact, KINDS, LinkedRequest, Options, RecordedImpact, Rights, TemplateInfo, admApi } from './admCyclesApi'
import { GoalField, ScopeChoice } from './CreateCycle'
import { ErrorBox, SectionCard, day, when } from './shared'
import type { TabProps } from './Workspace'

export function OverviewTab({ cycle, t, rights, options, onChanged, onDeleted }: TabProps & { rights: Rights | null; options: Options | null; onChanged: (c: Cycle) => void; onDeleted: () => void }) {
  const [f, setF] = useState({ name: cycle.name, code: cycle.code, strategicGoal: cycle.strategicGoal, dtGoal: cycle.dtGoal, eaGoal: cycle.eaGoal })
  const [domains, setDomains] = useState<string[]>(cycle.domains)
  const [stages, setStages] = useState<string[]>(cycle.stages)
  const [scenarioId, setScenarioId] = useState(cycle.scenarioId || '')
  const [err, setErr] = useState<unknown>(null)
  const edit = cycle.canEdit
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }))
  const del = async () => {
    if (!window.confirm(t('ac.delete_confirm'))) return
    try { await admApi.remove(cycle.id); onDeleted() } catch (e) { setErr(e) }
  }
  return (
    <>
      {cycle.checks.cycle.length > 0 && (
        <div className="ac-warn" role="status"><strong>{t('ac.cycle_checks')}</strong><ul className="ac-list">{cycle.checks.cycle.map(x => <li key={x.code}>{t(`ac.problem.${x.code}`)}</li>)}</ul></div>
      )}
      <SectionCard title={t('ac.sec.card')} help={t('ac.sec_help.card')} canEdit={edit} t={t}
        onSave={async () => onChanged(await admApi.update(cycle.id, { ...f, domains, stages, scenarioId: scenarioId || null }))}>
        <GoalField id="ov-sg" label={t('ac.f.strategicGoal')} value={f.strategicGoal} onChange={set('strategicGoal')} suggestions={options?.goals.strategic || []} disabled={!edit} />
        <GoalField id="ov-dg" label={t('ac.f.dtGoal')} value={f.dtGoal} onChange={set('dtGoal')} suggestions={options?.goals.dt || []} disabled={!edit} />
        <GoalField id="ov-eg" label={t('ac.f.eaGoal')} value={f.eaGoal} onChange={set('eaGoal')} suggestions={options?.goals.ea || []} disabled={!edit} />
        <div className="ac-field ac-field-wide">
          <label htmlFor="ov-name" className="ac-label">{t('ac.f.name')}</label>
          <div className="ac-hint">{t('ac.f.name_help')}</div>
          <input id="ov-name" className="ac-input" value={f.name} disabled={!edit} onChange={e => set('name')(e.target.value)} />
        </div>
        <div className="ac-field">
          <label htmlFor="ov-code" className="ac-label">{t('ac.f.code')}</label>
          <input id="ov-code" className="ac-input" value={f.code} disabled={!edit} onChange={e => set('code')(e.target.value)} />
        </div>
        <ScopeChoice domains={domains} stages={stages} onDomains={setDomains} onStages={setStages} disabled={!edit} />
        <div className="ac-field ac-field-wide">
          <label htmlFor="ov-scn" className="ac-label">{t('ac.f.scenarioId')}</label>
          <div className="ac-hint">{t('ac.hint.scenario')}</div>
          <select id="ov-scn" className="ac-input" value={scenarioId} disabled={!edit} onChange={e => setScenarioId(e.target.value)}>
            <option value="">{t('ac.no_scenario')}</option>
            {options?.scenarios.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </SectionCard>
      <ServiceRequestsCard cycle={cycle} t={t} />
      <ErrorBox error={err} t={t} />
      {rights?.canDelete && <div className="ac-actions"><button type="button" className="ac-btn ac-btn-danger" onClick={del}>{t('ac.delete')}</button></div>}
    </>
  )
}

/** EA Services requests that ran or tracked the cycle; linking is allowed on a completed cycle (it changes no content). */
export function ServiceRequestsCard({ cycle, t }: { cycle: Cycle; t: (k: string) => string }) {
  const { isAR } = useLang()
  const [rows, setRows] = useState<LinkedRequest[]>([])
  const [q, setQ] = useState('')
  const [found, setFound] = useState<LinkedRequest[]>([])
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { admApi.serviceRequests(cycle.id).then(r => setRows(Array.isArray(r) ? r : [])).catch(setErr) }, [cycle.id])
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

function FileList({ files, cycleId, t, onError }: { files: DeliverableFile[]; cycleId: string; t: (k: string) => string; onError: (e: unknown) => void }) {
  if (!files.length) return <p className="ac-muted ac-small">{t('ac.no_versions')}</p>
  return (
    <ul className="ac-files">
      {files.map(f => (
        <li key={f.id}>
          <button type="button" className="ac-btn ac-btn-link" onClick={() => admApi.download(cycleId, f).catch(onError)}>{f.fileName}</button>
          {f.origin === 'ORIGINAL' && <span className="ac-badge">{t('ac.original')}</span>}
          <span className="ac-muted ac-small"> {f.kind === 'SUPPORTING' ? '' : `v${f.version}`}{f.domain ? ` · ${t(`ac.domain.${f.domain}`)}` : ''} · {f.origin === 'ORIGINAL' ? `${t('ac.issued')} ${day(f.issuedAt)}` : when(f.generatedAt)}{f.generatedBy && f.origin !== 'ORIGINAL' ? ` · ${f.generatedBy}` : ''}{f.note ? ` · ${f.note}` : ''}</span>
        </li>
      ))}
    </ul>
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
  const [domain, setDomain] = useState<string>(cycle.domains[0] || '')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => {
    admApi.templates().then(setTemplates).catch(setErr)
    admApi.deliverables(cycle.id).then(setFiles).catch(setErr)
  }, [cycle.id])
  const generate = async (kind: DeliverableKind) => {
    setBusy(kind); setErr(null)
    try { const f = await admApi.generate(cycle.id, kind, kind === 'DOMAIN' ? domain : undefined); setFiles(x => [f, ...(x || [])]); await admApi.download(cycle.id, f) } catch (e) { setErr(e) } finally { setBusy(null) }
  }
  const added = (f: DeliverableFile) => setFiles(x => [f, ...(x || [])])
  const supporting = (files || []).filter(f => f.kind === 'SUPPORTING')
  return (
    <>
      <ErrorBox error={err} t={t} />
      <div className="ac-grid">
        {KINDS.map(k => {
          const tpl = templates.find(x => x.kind === k)
          const mine = (files || []).filter(f => f.kind === k)
          return (
            <section key={k} className="ac-card">
              <h3 className="ac-card-title">{tpl ? (isAR ? tpl.nameAr : tpl.nameEn) : t(`ac.kind.${k}`)}</h3>
              <div className="ac-muted ac-small">{t('ac.tpl.stage')} {tpl?.stage || ''} · {tpl?.format === 'PPTX' ? 'PowerPoint' : 'Word'}</div>
              {!tpl?.template && <p className="ac-warn-text ac-small">{t('ac.tpl.none_generate')}</p>}
              {canGenerate && (
                <div className="ac-actions">
                  {k === 'DOMAIN' && (
                    <>
                      <label htmlFor="dl-domain" className="ac-label">{t('ac.f.domain')}</label>
                      <select id="dl-domain" className="ac-input ac-input-inline" value={domain} onChange={e => setDomain(e.target.value)}>
                        {cycle.domains.map(d => <option key={d} value={d}>{t(`ac.domain.${d}`)}</option>)}
                      </select>
                    </>
                  )}
                  <button type="button" className="ac-btn ac-btn-primary" disabled={!tpl?.template || busy !== null} onClick={() => generate(k)}>{busy === k ? t('ac.generating') : t('ac.generate')}</button>
                </div>
              )}
              <FileList files={mine} cycleId={cycle.id} t={t} onError={setErr} />
              {canGenerate && <AddOriginal cycle={cycle} kind={k} t={t} onAdded={added} onError={setErr} />}
            </section>
          )
        })}
        <section className="ac-card">
          <h3 className="ac-card-title">{t('ac.kind.SUPPORTING')}</h3>
          <div className="ac-muted ac-small">{t('ac.supporting_help')}</div>
          <FileList files={supporting} cycleId={cycle.id} t={t} onError={setErr} />
          {canGenerate && <AddOriginal cycle={cycle} kind="SUPPORTING" t={t} onAdded={added} onError={setErr} />}
        </section>
      </div>
    </>
  )
}
