import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { Cycle, DeliverableFile, DeliverableKind, Impact, KINDS, Options, Rights, TemplateInfo, admApi } from './admCyclesApi'
import { GoalField, ScopeChoice } from './CreateCycle'
import { ErrorBox, SectionCard, when } from './shared'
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
      <ErrorBox error={err} t={t} />
      {rights?.canDelete && <div className="ac-actions"><button type="button" className="ac-btn ac-btn-danger" onClick={del}>{t('ac.delete')}</button></div>}
    </>
  )
}

export function ImpactTab({ cycle, t }: TabProps & { options: Options | null }) {
  const [impact, setImpact] = useState<Impact | null>(null)
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => { admApi.impact(cycle.id).then(setImpact).catch(setErr) }, [cycle.id])
  if (err) return <ErrorBox error={err} t={t} />
  if (!impact) return <p>{t('ac.loading')}</p>
  if (!impact.scenario) return <p className="ac-note">{t('ac.impact.no_scenario')}</p>
  const table = (heads: string[], rows: Array<Array<string | number>>) => (
    <div className="ac-table-wrap"><table className="ac-table">
      <thead><tr>{heads.map(h => <th key={h} scope="col">{t(`ac.f.${h}`)}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>) : <tr><td colSpan={heads.length} className="ac-muted">{t('ac.no_rows')}</td></tr>}</tbody>
    </table></div>
  )
  return (
    <>
      <p>{t('ac.impact.scenario')}: <strong>{impact.scenario.name}</strong></p>
      <div className="ac-tiles">
        <div className="ac-tile"><div className="ac-tile-n">{impact.metaModel.length}</div><div>{t('ac.impact.types')}</div></div>
        <div className="ac-tile"><div className="ac-tile-n">{impact.content.length}</div><div>{t('ac.impact.objects')}</div></div>
        <div className="ac-tile"><div className="ac-tile-n">{impact.links.length}</div><div>{t('ac.impact.links')}</div></div>
      </div>
      <SectionCard title={t('ac.impact.meta')} canEdit={false} t={t}>{table(['type', 'domain', 'objects', 'actions'], impact.metaModel.map(m => [m.type, m.domain, m.objects, m.actions]))}
        {table(['relationship', 'links'], impact.relationshipTypes.map(r => [r.type, r.links]))}</SectionCard>
      <SectionCard title={t('ac.impact.content')} canEdit={false} t={t}>{table(['name', 'type', 'domain', 'action'], impact.content.map(c => [c.name, c.type, c.domain, t(`ac.action.${c.action}`)]))}
        {table(['source', 'relationship', 'targetObject', 'action'], impact.links.map(l => [l.source, l.type, l.target, t(`ac.action.${l.action}`)]))}</SectionCard>
    </>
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
              {mine.length > 0 ? (
                <ul className="ac-files">
                  {mine.map(f => (
                    <li key={f.id}>
                      <button type="button" className="ac-btn ac-btn-link" onClick={() => admApi.download(cycle.id, f).catch(setErr)}>{f.fileName}</button>
                      <span className="ac-muted ac-small"> v{f.version}{f.domain ? ` · ${t(`ac.domain.${f.domain}`)}` : ''} · {when(f.generatedAt)}{f.generatedBy ? ` · ${f.generatedBy}` : ''}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="ac-muted ac-small">{t('ac.no_versions')}</p>}
            </section>
          )
        })}
      </div>
    </>
  )
}
