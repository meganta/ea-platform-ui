import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import {
  CATEGORIES, EaService, INPUT_TYPES, PERFORMERS, SERVICE_TYPES, ServiceType, ServiceWorkflow, Settings, SyncInfo, WorkflowInput, WorkflowTransition, easvcApi, nm,
} from './easvcApi'
import { ErrorBox, fill } from './shared'
import { ProcedureWorkflowsCard } from './Procedures'

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const emptyWorkflow = (): ServiceWorkflow => ({
  statuses: [
    { code: 'NEW', nameAr: 'طلب جديد', nameEn: 'New request', category: 'OPEN' },
    { code: 'COMPLETED', nameAr: 'تم التنفيذ', nameEn: 'Done', category: 'DONE' },
  ],
  transitions: [
    { code: 'OPEN_REQUEST', nameAr: 'فتح طلب جديد', nameEn: 'Open a new request', from: [], to: 'NEW', performer: 'REQUESTER', inputs: [] },
    { code: 'COMPLETE', nameAr: 'تنفيذ الطلب', nameEn: 'Complete the request', from: ['NEW'], to: 'COMPLETED', performer: 'EA_TEAM', inputs: [] },
  ],
})

/** Statuses and steps of one service, editable row by row; the server validates the result. */
export function WorkflowEditor({ value, onChange }: { value: ServiceWorkflow; onChange: (w: ServiceWorkflow) => void }) {
  const { t, isAR } = useLang()
  const w = value
  const set = (fn: (d: ServiceWorkflow) => void) => { const d = clone(w); fn(d); onChange(d) }
  const step = (i: number, fn: (s: WorkflowTransition) => void) => set(d => fn(d.transitions[i]))
  return (
    <div className="es-wf">
      <h4>{t('es.set.statuses')} <HelpTip text={t('es.set.statuses_help')} /></h4>
      <div className="es-table-wrap">
        <table className="es-table es-edit-table">
          <thead><tr><th>{t('es.set.status_code')}</th><th>{t('es.set.name_ar')}</th><th>{t('es.set.name_en')}</th><th>{t('es.set.category')}</th><th /></tr></thead>
          <tbody>
            {w.statuses.map((s, i) => (
              <tr key={i}>
                <td><input aria-label={`${t('es.set.status_code')} ${i + 1}`} className="form-input" dir="ltr" value={s.code} onChange={e => set(d => { d.statuses[i].code = e.target.value.toUpperCase() })} /></td>
                <td><input aria-label={`${t('es.set.name_ar')} ${i + 1}`} className="form-input" dir="rtl" value={s.nameAr} onChange={e => set(d => { d.statuses[i].nameAr = e.target.value })} /></td>
                <td><input aria-label={`${t('es.set.name_en')} ${i + 1}`} className="form-input" dir="ltr" value={s.nameEn} onChange={e => set(d => { d.statuses[i].nameEn = e.target.value })} /></td>
                <td>
                  <select aria-label={`${t('es.set.category')} ${i + 1}`} className="form-input" value={s.category} onChange={e => set(d => { d.statuses[i].category = e.target.value as any })}>
                    {[...CATEGORIES, 'CLOSED' as const].map(c => <option key={c} value={c}>{t(`es.category.${c}`)}</option>)}
                  </select>
                </td>
                <td><button type="button" className="btn btn-secondary" onClick={() => set(d => { d.statuses.splice(i, 1) })}>{t('es.set.remove')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-secondary" onClick={() => set(d => { d.statuses.push({ code: '', nameAr: '', nameEn: '', category: 'IN_PROGRESS' }) })}>{t('es.set.add_status')}</button>

      <h4>{t('es.set.steps')} <HelpTip text={t('es.set.steps_help')} /></h4>
      {w.transitions.map((tr, i) => (
        <fieldset key={i} className="es-step-edit">
          <legend>{i + 1}. {nm(tr, isAR) || tr.code}{!tr.from.length ? ` · ${t('es.set.opening_step')}` : ''}</legend>
          <div className="es-grid3">
            <div><label className="form-label" htmlFor={`es-tr-code-${i}`}>{t('es.set.step_code')}</label><input id={`es-tr-code-${i}`} className="form-input" dir="ltr" value={tr.code} onChange={e => step(i, s => { s.code = e.target.value.toUpperCase() })} /></div>
            <div><label className="form-label" htmlFor={`es-tr-ar-${i}`}>{t('es.set.name_ar')}</label><input id={`es-tr-ar-${i}`} className="form-input" dir="rtl" value={tr.nameAr} onChange={e => step(i, s => { s.nameAr = e.target.value })} /></div>
            <div><label className="form-label" htmlFor={`es-tr-en-${i}`}>{t('es.set.name_en')}</label><input id={`es-tr-en-${i}`} className="form-input" dir="ltr" value={tr.nameEn} onChange={e => step(i, s => { s.nameEn = e.target.value })} /></div>
            <div><label className="form-label" htmlFor={`es-tr-to-${i}`}>{t('es.set.to')}</label>
              <select id={`es-tr-to-${i}`} className="form-input" value={tr.to} onChange={e => step(i, s => { s.to = e.target.value })}>
                <option value="" />
                {w.statuses.map(s => <option key={s.code} value={s.code}>{nm(s, isAR)} ({s.code})</option>)}
              </select>
            </div>
            <div><label className="form-label" htmlFor={`es-tr-perf-${i}`}>{t('es.set.performer')}</label>
              <select id={`es-tr-perf-${i}`} className="form-input" value={tr.performer} onChange={e => step(i, s => { s.performer = e.target.value as any })}>
                {PERFORMERS.map(p => <option key={p} value={p}>{t(`es.performer.${p}`)}</option>)}
              </select>
            </div>
            <div className="es-check-cell"><label className="es-check"><input type="checkbox" checked={!!tr.commentRequired} onChange={e => step(i, s => { s.commentRequired = e.target.checked })} /> {t('es.set.comment_required')}</label></div>
          </div>
          <div className="es-from">
            <span className="form-label">{t('es.set.from')}</span>
            {w.statuses.map(s => (
              <label key={s.code} className="es-check"><input type="checkbox" checked={tr.from.includes(s.code)} onChange={e => step(i, x => { x.from = e.target.checked ? [...x.from, s.code] : x.from.filter(f => f !== s.code) })} /> {nm(s, isAR)}</label>
            ))}
          </div>
          <div className="es-inputs-edit">
            <span className="form-label">{t('es.set.inputs')}</span>
            {tr.inputs.map((inp, k) => (
              <div key={k} className="es-grid5">
                <input aria-label={t('es.set.input_key')} className="form-input" dir="ltr" placeholder={t('es.set.input_key')} value={inp.key} onChange={e => step(i, s => { s.inputs[k].key = e.target.value.toLowerCase() })} />
                <input aria-label={t('es.set.label_ar')} className="form-input" dir="rtl" placeholder={t('es.set.label_ar')} value={inp.labelAr} onChange={e => step(i, s => { s.inputs[k].labelAr = e.target.value })} />
                <input aria-label={t('es.set.label_en')} className="form-input" dir="ltr" placeholder={t('es.set.label_en')} value={inp.labelEn} onChange={e => step(i, s => { s.inputs[k].labelEn = e.target.value })} />
                <select aria-label={t('es.set.input_type')} className="form-input" value={inp.type} onChange={e => step(i, s => { s.inputs[k].type = e.target.value as any })}>
                  {INPUT_TYPES.map(x => <option key={x} value={x}>{t(`es.input_type.${x}`)}</option>)}
                </select>
                <div className="es-row">
                  <label className="es-check"><input type="checkbox" checked={inp.required} onChange={e => step(i, s => { s.inputs[k].required = e.target.checked })} /> {t('es.set.input_required')}</label>
                  <button type="button" className="btn btn-secondary" onClick={() => step(i, s => { s.inputs.splice(k, 1) })}>{t('es.set.remove')}</button>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" onClick={() => step(i, s => { s.inputs.push({ key: '', labelAr: '', labelEn: '', type: 'FILE', required: false } as WorkflowInput) })}>{t('es.set.add_input')}</button>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => set(d => { d.transitions.splice(i, 1) })}>{t('es.set.remove')}</button>
        </fieldset>
      ))}
      <button type="button" className="btn btn-secondary" onClick={() => set(d => { d.transitions.push({ code: '', nameAr: '', nameEn: '', from: [], to: '', performer: 'EA_TEAM', inputs: [] }) })}>{t('es.set.add_step')}</button>
    </div>
  )
}

type Draft = Pick<EaService, 'code' | 'nameAr' | 'nameEn' | 'descriptionAr' | 'descriptionEn' | 'serviceType' | 'ownerUnit' | 'slaDays' | 'active' | 'workflow'> & { id?: string }

function ServiceEditor({ initial, onSaved, onCancel }: { initial: Draft; onSaved: () => void; onCancel: () => void }) {
  const { t } = useLang()
  const [d, setD] = useState<Draft>(initial)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const field = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(x => ({ ...x, [k]: v }))
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null)
    const body: any = { nameAr: d.nameAr, nameEn: d.nameEn, descriptionAr: d.descriptionAr || '', descriptionEn: d.descriptionEn || '', serviceType: d.serviceType, ownerUnit: d.ownerUnit || '', slaDays: d.slaDays, active: d.active, workflow: d.workflow }
    try { if (d.id) await easvcApi.updateService(d.id, body); else await easvcApi.createService({ ...body, code: d.code }); onSaved() } catch (err) { setError(err) } finally { setBusy(false) }
  }
  const text = (k: 'code' | 'nameAr' | 'nameEn' | 'ownerUnit', l: string, dir?: 'rtl' | 'ltr') => (
    <div className="form-group"><label className="form-label" htmlFor={`es-svc-${k}`}>{l}</label>
      <input id={`es-svc-${k}`} className="form-input" dir={dir} disabled={k === 'code' && !!d.id} value={(d[k] as string) || ''} onChange={e => field(k, e.target.value as any)} /></div>
  )
  return (
    <form className="es-card es-form" onSubmit={save}>
      {text('code', t('es.set.code'), 'ltr')}
      {text('ownerUnit', t('es.set.owner_unit'))}
      {text('nameAr', t('es.set.name_ar'), 'rtl')}
      {text('nameEn', t('es.set.name_en'), 'ltr')}
      <div className="form-group es-wide"><label className="form-label" htmlFor="es-svc-dar">{t('es.set.description_ar')}</label><textarea id="es-svc-dar" className="form-input" dir="rtl" rows={3} value={d.descriptionAr || ''} onChange={e => field('descriptionAr', e.target.value)} /></div>
      <div className="form-group es-wide"><label className="form-label" htmlFor="es-svc-den">{t('es.set.description_en')}</label><textarea id="es-svc-den" className="form-input" dir="ltr" rows={3} value={d.descriptionEn || ''} onChange={e => field('descriptionEn', e.target.value)} /></div>
      <div className="form-group"><label className="form-label" htmlFor="es-svc-type">{t('es.set.service_type')}</label>
        <select id="es-svc-type" className="form-input" value={d.serviceType} onChange={e => field('serviceType', e.target.value as ServiceType)}>
          {SERVICE_TYPES.map(x => <option key={x} value={x}>{t(`es.type.${x}`)} - {t(`es.type_help.${x}`)}</option>)}
        </select></div>
      <div className="form-group"><label className="form-label" htmlFor="es-svc-sla">{t('es.set.sla')}</label>
        <input id="es-svc-sla" className="form-input" type="number" min={1} max={365} value={d.slaDays ?? ''} onChange={e => field('slaDays', e.target.value ? Number(e.target.value) : null)} /></div>
      <div className="es-wide"><label className="es-check"><input id="es-svc-active" type="checkbox" checked={d.active} onChange={e => field('active', e.target.checked)} /> {t('es.set.active')}</label></div>
      <div className="es-wide"><h3>{t('es.set.workflow')}</h3><WorkflowEditor value={d.workflow} onChange={w => field('workflow', w)} /></div>
      <div className="es-wide"><ErrorBox error={error} t={t} /></div>
      <div className="es-row es-wide">
        <button type="submit" className="btn btn-primary" disabled={busy}>{t('es.set.save_service')}</button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t('es.cancel')}</button>
      </div>
    </form>
  )
}

function JiraSettings() {
  const { t, isAR } = useLang()
  const [s, setS] = useState<Settings | null>(null)
  const [info, setInfo] = useState<SyncInfo | null>(null)
  const [services, setServices] = useState<EaService[]>([])
  const [labels, setLabels] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => {
    easvcApi.settings().then(x => { setS(x); setLabels(x.jiraSync.labels.join(', ')) }).catch(setError)
    easvcApi.syncStatus().then(setInfo).catch(() => setInfo(null))
    easvcApi.catalogue(true).then(setServices).catch(() => setServices([]))
  }, [])
  if (!s) return error ? <ErrorBox error={error} t={t} /> : <p>{t('es.loading')}</p>
  const statuses = new Map<string, { nameAr: string; nameEn: string }>()
  for (const sv of services) for (const st of sv.workflow.statuses) if (!statuses.has(st.code)) statuses.set(st.code, st)
  const j = s.jiraSync
  const setJ = (p: Partial<typeof j>) => setS({ ...s, jiraSync: { ...j, ...p } })
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null); setMsg(null)
    try {
      const saved = await easvcApi.saveSettings({ defaultSlaDays: s!.defaultSlaDays, jiraSync: { ...j, labels: labels.split(',').map(x => x.trim()).filter(Boolean) } })
      setS(saved); setMsg(t('es.saved'))
    } catch (err) { setError(err) }
  }
  return (
    <form className="es-card es-form" onSubmit={save}>
      <h3 className="es-wide">{t('es.set.general')}</h3>
      <div className="form-group"><label className="form-label" htmlFor="es-default-sla">{t('es.set.default_sla')}</label>
        <input id="es-default-sla" className="form-input" type="number" min={1} max={365} value={s.defaultSlaDays ?? ''} onChange={e => setS({ ...s, defaultSlaDays: e.target.value ? Number(e.target.value) : null })} />
        <div className="es-dim">{t('es.set.default_sla_help')}</div></div>
      <h3 className="es-wide">{t('es.set.jira')} <HelpTip text={t('es.set.jira_help')} /></h3>
      <p className="es-wide es-dim">{info?.provider.configured ? fill(t('es.set.jira_configured'), { url: info.provider.baseUrl || '' }) : t('es.set.jira_not_configured')}</p>
      <div className="es-wide"><label className="es-check"><input id="es-jira-enabled" type="checkbox" checked={j.enabled} onChange={e => setJ({ enabled: e.target.checked })} /> {t('es.set.jira_enabled')}</label></div>
      <div className="form-group"><label className="form-label" htmlFor="es-jira-project">{t('es.set.jira_project')}</label><input id="es-jira-project" className="form-input" dir="ltr" value={j.projectKey} onChange={e => setJ({ projectKey: e.target.value.toUpperCase() })} /></div>
      <div className="form-group"><label className="form-label" htmlFor="es-jira-type">{t('es.set.jira_issue_type')}</label><input id="es-jira-type" className="form-input" dir="ltr" value={j.issueType} onChange={e => setJ({ issueType: e.target.value })} /></div>
      <div className="form-group es-wide"><label className="form-label" htmlFor="es-jira-labels">{t('es.set.jira_labels')}</label><input id="es-jira-labels" className="form-input" dir="ltr" value={labels} onChange={e => setLabels(e.target.value)} /></div>
      <div className="es-wide">
        <h4>{t('es.set.jira_status_map')}</h4>
        <p className="es-dim">{t('es.set.jira_status_map_help')}</p>
        <div className="es-map">
          {[...statuses].map(([code, st]) => (
            <div key={code} className="form-group">
              <label className="form-label" htmlFor={`es-map-${code}`}>{nm(st, isAR)} <span className="es-dim" dir="ltr">({code})</span></label>
              <input id={`es-map-${code}`} className="form-input" dir="ltr" value={j.statusMap[code] || ''} onChange={e => setJ({ statusMap: { ...j.statusMap, [code]: e.target.value } })} />
            </div>
          ))}
        </div>
      </div>
      {info && Object.keys(info.requests).length > 0 && (
        <div className="es-wide"><h4>{t('es.set.jira_counts')}</h4><div className="es-tags">{Object.entries(info.requests).map(([k, n]) => <span key={k} className="es-badge es-neutral">{t(`es.sync.${k}`)}: {n}</span>)}</div></div>
      )}
      <div className="es-wide"><ErrorBox error={error} t={t} />{msg && <span className="es-ok">{msg}</span>}</div>
      <div className="es-wide"><button type="submit" className="btn btn-primary">{t('es.set.save_settings')}</button></div>
    </form>
  )
}

/** EA Services settings (EaServices.Manage): the catalogue with each service's workflow, and requests / Jira settings. */
export default function SettingsPanel({ onChanged }: { onChanged: () => void }) {
  const { t, isAR } = useLang()
  const [services, setServices] = useState<EaService[] | null>(null)
  const [editing, setEditing] = useState<Draft | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const load = () => easvcApi.catalogue(true).then(setServices).catch(setError)
  useEffect(() => { load() }, [])

  async function addDefaults() {
    setMsg(null); setError(null)
    try { const r = await easvcApi.addDefaults(); setMsg(r.added.length ? fill(t('es.set.added'), { codes: r.added.join(', ') }) : t('es.set.nothing_added')); load(); onChanged() } catch (e) { setError(e) }
  }
  async function remove(s: EaService) {
    if (!window.confirm(t('es.set.delete_confirm'))) return
    setError(null)
    try { await easvcApi.deleteService(s.id); load(); onChanged() } catch (e) { setError(e) }
  }

  if (editing) return <ServiceEditor initial={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); onChanged() }} />
  return (
    <div>
      <section className="es-card">
        <div className="es-card-head">
          <h3>{t('es.set.catalogue')} <HelpTip text={t('es.set.catalogue_help')} /></h3>
          <div className="es-row">
            <button className="btn btn-secondary" onClick={addDefaults}>{t('es.set.add_defaults')}</button>
            <button className="btn btn-primary" onClick={() => setEditing({ code: '', nameAr: '', nameEn: '', descriptionAr: '', descriptionEn: '', serviceType: 'BOTH', ownerUnit: '', slaDays: null, active: true, workflow: emptyWorkflow() })}>{t('es.set.new_service')}</button>
          </div>
        </div>
        {msg && <p className="es-ok">{msg}</p>}
        <ErrorBox error={error} t={t} />
        {!services ? <p>{t('es.loading')}</p> : (
          <div className="es-table-wrap">
            <table className="es-table">
              <thead><tr><th>{t('es.set.code')}</th><th>{t('es.col.service')}</th><th>{t('es.set.service_type')}</th><th>{t('es.set.workflow')}</th><th /></tr></thead>
              <tbody>
                {services.map(s => (
                  <tr key={s.id}>
                    <td dir="ltr">{s.code}</td>
                    <td><strong>{nm(s, isAR)}</strong>{!s.active && <span className="es-badge es-bad es-ms">{t('es.inactive')}</span>}</td>
                    <td>{t(`es.type.${s.serviceType}`)}</td>
                    <td>{t(`es.source.${s.workflowSource}`)} · {fill(t('es.set.version'), { n: s.workflowVersion })} · {fill(t('es.steps_count'), { n: s.workflow.transitions.length })}</td>
                    <td className="es-row">
                      <button className="btn btn-secondary" onClick={() => setEditing({ ...clone(s) })}>{t('es.set.edit')}</button>
                      {s.requestCount === 0 && <button className="btn btn-secondary" onClick={() => remove(s)}>{t('es.set.delete')}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ProcedureWorkflowsCard onChanged={() => { load(); onChanged() }} />
      <JiraSettings />
    </div>
  )
}
