import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { Cycle, DeliverableFile, KINDS, Options, Rights, STAGES, admApi } from './admCyclesApi'
import { GoalField, ScopeChoice } from './CreateCycle'
import { ServiceRequestsCard } from './CycleTabs'
import { ErrorBox, Ltr, SectionCard } from './shared'
import type { TabProps } from './Workspace'
import { GapHeatmap, MaturityBars, ScoreBars } from './Charts'
import { domainMaturity } from './cyclesModel'

export type StageState = 'DONE' | 'CURRENT' | 'UPCOMING' | 'OUTSIDE'
export interface StageRow { stage: string; state: StageState; start: string; end: string }

/** Each methodology stage of the cycle: outside the cycle, done, current or upcoming (by status, then by the charter's dates). */
export function stageRows(cycle: Pick<Cycle, 'stages' | 'status' | 'content'>, today = new Date().toISOString().slice(0, 10)): StageRow[] {
  const timeline = cycle.content?.charter?.timeline || []
  return STAGES.map(stage => {
    const tl = timeline.find(x => String(x.stage) === stage)
    const start = tl?.start || ''
    const end = tl?.end || ''
    const inCycle = stage === '1' || cycle.stages.includes(stage)
    let state: StageState
    if (!inCycle) state = 'OUTSIDE'
    else if (cycle.status === 'COMPLETED') state = 'DONE'
    else if (stage === '1' && cycle.status !== 'DRAFT') state = 'DONE'
    else if (stage === '1') state = 'CURRENT'
    else if (cycle.status !== 'IN_PROGRESS') state = 'UPCOMING'
    else if (end && end < today.slice(0, end.length)) state = 'DONE'
    else if (start && start <= today.slice(0, start.length)) state = 'CURRENT'
    else state = 'UPCOMING'
    return { stage, state, start, end }
  })
}

/** Deliverables the cycle should issue (one domain document per domain in scope) and how many have a file. */
export function deliverableCoverage(cycle: Pick<Cycle, 'domains'>, files: DeliverableFile[]) {
  const needed = KINDS.flatMap(k => (k === 'DOMAIN' ? cycle.domains.map(d => `${k}:${d}`) : [`${k}:`]))
  const have = new Set(files.filter(f => f.kind !== 'SUPPORTING').map(f => `${f.kind}:${f.kind === 'DOMAIN' ? f.domain || '' : ''}`))
  return { issued: needed.filter(n => have.has(n)).length, needed: needed.length }
}

export function OverviewTab({ cycle, canEdit, t, rights, options, onChanged, onDeleted, go }: TabProps & { rights: Rights | null; options: Options | null; onChanged: (c: Cycle) => void; onDeleted: () => void }) {
  const onTab = (x: Parameters<NonNullable<TabProps['go']>>[0]) => go?.(x)
  const { isAR } = useLang()
  const [editing, setEditing] = useState(false)
  const [files, setFiles] = useState<DeliverableFile[] | null>(null)
  const [requests, setRequests] = useState<number | null>(null)
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => { admApi.deliverables(cycle.id).then(f => setFiles(Array.isArray(f) ? f : [])).catch(() => setFiles([])) }, [cycle.id])
  const del = async () => {
    if (!window.confirm(t('ac.delete_confirm'))) return
    try { await admApi.remove(cycle.id); onDeleted() } catch (e) { setErr(e) }
  }
  const inits = cycle.content.initiatives || []
  const approved = inits.filter(i => i.decision === 'APPROVED').length
  const rejected = inits.filter(i => i.decision === 'REJECTED').length
  const top = inits.map((x, i) => ({ x, p: cycle.priority[i] }))
    .filter(r => r.x.decision !== 'REJECTED' && r.p && r.p.rank !== null)
    .sort((a, b) => (a.p!.rank as number) - (b.p!.rank as number)).slice(0, 3)
  const cover = files ? deliverableCoverage(cycle, files) : null
  const scenario = cycle.scenarioId ? options?.scenarios.find(s => s.id === cycle.scenarioId)?.name || t('ac.view_not_found') : null
  const arrow = isAR ? '←' : '→'
  const goals: Array<[string, string]> = [['strategicGoal', cycle.strategicGoal], ['dtGoal', cycle.dtGoal], ['eaGoal', cycle.eaGoal]]
  return (
    <>
      {cycle.checks.cycle.length > 0 && (
        <div className="ac-warn" role="status"><strong>{t('ac.cycle_checks')}</strong><ul className="ac-list">{cycle.checks.cycle.map(x => <li key={x.code}>{t(`ac.problem.${x.code}`)}</li>)}</ul></div>
      )}
      <div className="stat-grid-5 ac-stats">
        <div className="ac-tile"><div className="ac-tile-n">{cycle.domains.length}</div><div>{t('ac.ov.domains')}</div></div>
        <button type="button" className="ac-tile ac-tile-btn" onClick={() => onTab('initiatives')}>
          <div className="ac-tile-n">{inits.length}</div><div>{t('ac.ov.initiatives')}</div>
          {(approved > 0 || rejected > 0) && <div className="ac-small">{approved} {t('ac.ov.approved')} · {rejected} {t('ac.ov.rejected')}</div>}
        </button>
        <button type="button" className="ac-tile ac-tile-btn" onClick={() => onTab('gaps')}><div className="ac-tile-n">{(cycle.content.gaps || []).length}</div><div>{t('ac.ov.gaps')}</div></button>
        <button type="button" className="ac-tile ac-tile-btn" onClick={() => onTab('deliverables')}>
          <div className="ac-tile-n">{cover ? <Ltr>{`${cover.issued}/${cover.needed}`}</Ltr> : '…'}</div><div>{t('ac.ov.deliverables')}</div>
        </button>
        <div className="ac-tile"><div className="ac-tile-n">{requests ?? '…'}</div><div>{t('ac.ov.requests')}</div></div>
      </div>

      <section className="ac-card" aria-labelledby="ac-stages-title">
        <h3 id="ac-stages-title" className="ac-card-title">{t('ac.ov.stages')}</h3>
        <ol className="ac-stages">
          {stageRows(cycle).map(r => (
            <li key={r.stage} className={`ac-stage ac-stage-${r.state}`}>
              <span className="ac-stage-dot" aria-hidden="true">{r.state === 'DONE' ? '✓' : r.stage}</span>
              <span className="ac-stage-name">{t(`ac.stage.${r.stage}`)}</span>
              <span className="ac-stage-state">{t(`ac.ov.state.${r.state}`)}</span>
              {(r.start || r.end) && r.state !== 'OUTSIDE' && <Ltr className="ac-stage-dates">{[r.start, r.end].filter(Boolean).join(' – ')}</Ltr>}
            </li>
          ))}
        </ol>
      </section>

      <section className="ac-card" aria-labelledby="ac-chain-title">
        <h3 id="ac-chain-title" className="ac-card-title">{t('ac.ov.chain')}</h3>
        <div className="ac-chain">
          {goals.map(([k, v], i) => (
            <div key={k} className="ac-chain-step">
              {i > 0 && <span className="ac-chain-arrow" aria-hidden="true">{arrow}</span>}
              <div className="ac-chain-box"><div className="ac-label">{t(`ac.f.${k}`)}</div><div dir="auto">{v || '—'}</div></div>
            </div>
          ))}
        </div>
        <div className="ac-chips ac-ov-scope">
          {cycle.domains.map(d => <span key={d} className="ac-chip">{t(`ac.domain.${d}`)}</span>)}
        </div>
        <div className="ac-muted ac-small">{t('ac.f.scenarioId')}: {scenario || t('ac.no_scenario')}</div>
      </section>

      <div className="ac-grid ac-grid-2">
        <section className="ac-card" aria-labelledby="ac-top-title">
          <h3 id="ac-top-title" className="ac-card-title">{t('ac.ov.top')}</h3>
          {!top.length ? <p className="ac-muted">{t('ac.ov.top_none')}</p> : (
            <ScoreBars t={t} limit={6} onOpen={k => go?.('initiatives', { initiative: Number(k) })}
              rows={inits.map((x, i) => ({ key: String(i), rank: cycle.priority[i]?.rank ?? null, code: x.code, name: x.name, band: cycle.priority[i]?.band ?? null, total: cycle.priority[i]?.total ?? null, rejected: x.decision === 'REJECTED' }))} />
          )}
          {inits.length > 0 && <button type="button" className="ac-btn ac-btn-link" onClick={() => onTab('initiatives')}>{t('ac.ov.all_initiatives')}</button>}
        </section>
        <section className="ac-card" aria-labelledby="ac-mat-title">
          <h3 id="ac-mat-title" className="ac-card-title">{t('ac.ov.maturity')}</h3>
          <p className="ac-muted ac-small">{t('ac.ov.maturity_help')}</p>
          <MaturityBars rows={domainMaturity(cycle.content, cycle.domains)} t={t} onDomain={d => go?.('domains', { domain: d })} />
        </section>
      </div>
      {(cycle.content.gaps || []).length > 0 && (
        <section className="ac-card" aria-labelledby="ac-gapmap-title">
          <h3 id="ac-gapmap-title" className="ac-card-title">{t('ac.ov.gapmap')}</h3>
          <GapHeatmap gaps={cycle.content.gaps} domains={cycle.domains} t={t} />
        </section>
      )}

      {canEdit && !editing && <div className="ac-actions"><button type="button" className="ac-btn" onClick={() => setEditing(true)}>{t('ac.ov.edit')}</button></div>}
      {canEdit && editing && <CycleCardEditor cycle={cycle} options={options} t={t} onSaved={c => { onChanged(c); setEditing(false) }} onCancel={() => setEditing(false)} />}

      <ServiceRequestsCard cycle={cycle} t={t} onCount={setRequests} />
      <ErrorBox error={err} t={t} />
      {rights?.canDelete && <div className="ac-actions"><button type="button" className="ac-btn ac-btn-danger" onClick={del}>{t('ac.delete')}</button></div>}
    </>
  )
}

/** The cycle card form: goal chain, name, code, scope, stages and target state. */
function CycleCardEditor({ cycle, options, t, onSaved, onCancel }: { cycle: Cycle; options: Options | null; t: (k: string) => string; onSaved: (c: Cycle) => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: cycle.name, code: cycle.code, strategicGoal: cycle.strategicGoal, dtGoal: cycle.dtGoal, eaGoal: cycle.eaGoal })
  const [domains, setDomains] = useState<string[]>(cycle.domains)
  const [stages, setStages] = useState<string[]>(cycle.stages)
  const [scenarioId, setScenarioId] = useState(cycle.scenarioId || '')
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }))
  return (
    <SectionCard title={t('ac.sec.card')} help={t('ac.sec_help.card')} canEdit t={t}
      onSave={async () => onSaved(await admApi.update(cycle.id, { ...f, domains, stages, scenarioId: scenarioId || null }))}>
      <GoalField id="ov-sg" label={t('ac.f.strategicGoal')} value={f.strategicGoal} onChange={set('strategicGoal')} suggestions={options?.goals.strategic || []} />
      <GoalField id="ov-dg" label={t('ac.f.dtGoal')} value={f.dtGoal} onChange={set('dtGoal')} suggestions={options?.goals.dt || []} />
      <GoalField id="ov-eg" label={t('ac.f.eaGoal')} value={f.eaGoal} onChange={set('eaGoal')} suggestions={options?.goals.ea || []} />
      <div className="ac-field ac-field-wide">
        <label htmlFor="ov-name" className="ac-label">{t('ac.f.name')}</label>
        <div className="ac-hint">{t('ac.f.name_help')}</div>
        <input id="ov-name" className="ac-input" value={f.name} onChange={e => set('name')(e.target.value)} />
      </div>
      <div className="ac-field">
        <label htmlFor="ov-code" className="ac-label">{t('ac.f.code')}</label>
        <input id="ov-code" className="ac-input" dir="ltr" value={f.code} onChange={e => set('code')(e.target.value)} />
      </div>
      <ScopeChoice domains={domains} stages={stages} onDomains={setDomains} onStages={setStages} />
      <div className="ac-field ac-field-wide">
        <label htmlFor="ov-scn" className="ac-label">{t('ac.f.scenarioId')}</label>
        <div className="ac-hint">{t('ac.hint.scenario')}</div>
        <select id="ov-scn" className="ac-input" value={scenarioId} onChange={e => setScenarioId(e.target.value)}>
          <option value="">{t('ac.no_scenario')}</option>
          {options?.scenarios.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div className="ac-actions"><button type="button" className="ac-btn" onClick={onCancel}>{t('ac.cancel')}</button></div>
    </SectionCard>
  )
}
