import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { Charter, DECISIONS, DOMAINS, DomainContent, GAP_CATEGORIES, Options, Row, STAGES, admApi } from './admCyclesApi'
import { Col, ErrorBox, LinesEditor, ReadField, RowsEditor, SectionCard, TextField } from './shared'
import type { TabProps } from './Workspace'

const MATURITY = ['', '0', '1', '2', '3', '4', '5']

export function CharterTab({ cycle, canEdit, save, t }: TabProps) {
  const [c, setC] = useState<Charter>(cycle.content.charter)
  const [dc, setDc] = useState<string[]>(cycle.content.dataCollection)
  const set = <K extends keyof Charter>(k: K) => (v: Charter[K]) => setC(x => ({ ...x, [k]: v }))
  const stageOpts = STAGES.filter(s => cycle.stages.includes(s)).map(s => ({ value: s, label: `${s}. ${t(`ac.stage.${s}`)}` }))
  return (
    <>
      {cycle.checks.charter.length > 0 && (
        <div className="ac-warn" role="status"><strong>{t('ac.charter_checks')}</strong><ul className="ac-list">{cycle.checks.charter.map(x => <li key={x.code}>{t(`ac.problem.${x.code}`)}</li>)}</ul></div>
      )}
      <SectionCard title={t('ac.sec.charter')} help={t('ac.sec_help.charter')} canEdit={canEdit} t={t} onSave={() => save('charter', c)}>
        <TextField id="ch-overview" label={t('ac.f.overview')} value={c.overview} onChange={set('overview')} disabled={!canEdit} />
        <TextField id="ch-need" label={t('ac.f.businessNeed')} value={c.businessNeed} onChange={set('businessNeed')} disabled={!canEdit} />
        <TextField id="ch-objective" label={t('ac.f.objective')} value={c.objective} onChange={set('objective')} disabled={!canEdit} />
        <TextField id="ch-just" label={t('ac.f.justification')} value={c.justification} onChange={set('justification')} disabled={!canEdit} rows={3} />
        <h4 className="ac-sub">{t('ac.f.expectedOutputs')}</h4>
        <p className="ac-hint">{t('ac.hint.outputs')}</p>
        <RowsEditor id="ch-out" rows={c.expectedOutputs} t={t} disabled={!canEdit} onChange={v => set('expectedOutputs')(v as Charter['expectedOutputs'])}
          cols={[{ key: 'output', wide: true }, { key: 'scopeItem' }, { key: 'requirement' }]} />
        <LinesEditor id="ch-req" label={t('ac.f.requirements')} hint={t('ac.hint.requirements')} value={c.requirements} onChange={set('requirements')} disabled={!canEdit} />
        <LinesEditor id="ch-hs" label={t('ac.f.horizontalScope')} hint={t('ac.hint.horizontal')} value={c.horizontalScope} onChange={set('horizontalScope')} disabled={!canEdit} />
        <LinesEditor id="ch-cap" label={t('ac.f.capabilities')} value={c.capabilities} onChange={set('capabilities')} disabled={!canEdit} />
        <LinesEditor id="ch-vp" label={t('ac.f.viewpoints')} value={c.viewpoints} onChange={set('viewpoints')} disabled={!canEdit} />
        <LinesEditor id="ch-sh" label={t('ac.f.stakeholders')} value={c.stakeholders} onChange={set('stakeholders')} disabled={!canEdit} />
        <h4 className="ac-sub">{t('ac.f.committee')}</h4>
        <RowsEditor id="ch-com" rows={c.committee} t={t} disabled={!canEdit} onChange={v => set('committee')(v as Charter['committee'])} cols={[{ key: 'name' }, { key: 'role', wide: true }, { key: 'unit' }]} />
        <h4 className="ac-sub">{t('ac.f.timeline')}</h4>
        <RowsEditor id="ch-tl" rows={c.timeline} t={t} disabled={!canEdit} onChange={v => set('timeline')(v as Charter['timeline'])}
          cols={[{ key: 'stage', type: 'select', options: stageOpts }, { key: 'start' }, { key: 'end' }]} />
        <p className="ac-hint">{t('ac.hint.dates')}</p>
        <TextField id="ch-wp" label={t('ac.f.workPlan')} value={c.workPlan} onChange={set('workPlan')} disabled={!canEdit} rows={3} />
        <TextField id="ch-cp" label={t('ac.f.communicationPlan')} value={c.communicationPlan} onChange={set('communicationPlan')} disabled={!canEdit} rows={3} />
      </SectionCard>
      <SectionCard title={t('ac.f.dataCollection')} help={t('ac.sec_help.dataCollection')} canEdit={canEdit} t={t} onSave={() => save('dataCollection', dc)}>
        <LinesEditor id="ch-dc" label={t('ac.f.dataCollection')} value={dc} onChange={setDc} disabled={!canEdit} />
      </SectionCard>
    </>
  )
}

function DomainEditor({ cycle, domain, canEdit, save, t, options }: TabProps & { domain: string; options: Options | null }) {
  const { isAR } = useLang()
  const [d, setD] = useState<DomainContent>(cycle.content.domains[domain as keyof typeof cycle.content.domains] as DomainContent)
  const [err, setErr] = useState<unknown>(null)
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => { setD(cycle.content.domains[domain as keyof typeof cycle.content.domains] as DomainContent) }, [cycle, domain])
  if (!d) return null
  const set = <K extends keyof DomainContent>(k: K) => (v: DomainContent[K]) => setD(x => ({ ...x, [k]: v }))
  const prefill = async () => {
    setErr(null); setNote(null)
    try {
      const r = await admApi.prefill(cycle.id, 'components', domain)
      const have = new Set(d.components.map(c => c.name))
      const add = (r.components || []).filter(c => !have.has(c.name)).map(c => ({ name: c.name, description: c.description, maturity: null, target: null, notes: '' }))
      set('components')([...d.components, ...add]); setNote(r.note || `${t('ac.prefill_added')}: ${add.length}`)
    } catch (e) { setErr(e) }
  }
  const mat = MATURITY.map(v => ({ value: v, label: v === '' ? t('ac.maturity.none') : `${v} - ${t(`ac.maturity.${v}`)}` }))
  const views = [{ value: '', label: t('ac.no_view') }, ...(options?.views || []).map(v => ({ value: v.id, label: (isAR && v.nameAr) || v.name }))]
  const viewSelect = (key: 'currentViewId' | 'targetViewId') => !canEdit
    ? <ReadField label={t(`ac.f.${key}`)} value={d[key] ? views.find(v => v.value === d[key])?.label || t('ac.view_not_found') : t('ac.no_view')} />
    : (
    <div className="ac-field">
      <label htmlFor={`dm-${domain}-${key}`} className="ac-label">{t(`ac.f.${key}`)}</label>
      <select id={`dm-${domain}-${key}`} className="ac-input" value={d[key] || ''} disabled={!canEdit} onChange={e => set(key)(e.target.value || null)}>
        {views.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
      </select>
    </div>
  )
  const decisions: Col['options'] = DECISIONS.map(x => ({ value: x, label: t(`ac.decision.${x}`) }))
  const domainOpts = DOMAINS.filter(x => x !== domain).map(x => ({ value: x, label: t(`ac.domain.${x}`) }))
  return (
    <SectionCard title={t(`ac.domain.${domain}`)} help={t('ac.sec_help.domain')} canEdit={canEdit} t={t} onSave={() => save('domain', d, domain)}>
      <TextField id={`dm-${domain}-purpose`} label={t('ac.f.purpose')} value={d.purpose} onChange={set('purpose')} disabled={!canEdit} rows={2} />
      <h4 className="ac-sub">{t('ac.sub.current')}</h4>
      {viewSelect('currentViewId')}
      <div className="ac-actions"><span className="ac-label">{t('ac.f.components')}</span>{canEdit && <button type="button" className="ac-btn" onClick={prefill}>{t('ac.prefill_components')}</button>}{note && <span role="status" className="ac-ok">{note}</span>}</div>
      <ErrorBox error={err} t={t} />
      <RowsEditor id={`dm-${domain}-comp`} rows={d.components} t={t} disabled={!canEdit} onChange={v => set('components')(v as DomainContent['components'])}
        empty={{ name: '', description: '', maturity: null, target: null, notes: '' }}
        cols={[{ key: 'name' }, { key: 'description', wide: true }, { key: 'maturity', type: 'select', options: mat, numeric: true }, { key: 'target', type: 'select', options: mat, numeric: true }, { key: 'notes' }]} />
      <h4 className="ac-sub">{t('ac.f.observations')}</h4>
      <RowsEditor id={`dm-${domain}-obs`} rows={d.observations} t={t} disabled={!canEdit} onChange={v => set('observations')(v as DomainContent['observations'])} cols={[{ key: 'observation', wide: true }, { key: 'impact', wide: true }]} />
      <h4 className="ac-sub">{t('ac.f.recommendations')}</h4>
      <RowsEditor id={`dm-${domain}-rec`} rows={d.recommendations} t={t} disabled={!canEdit} onChange={v => set('recommendations')(v as DomainContent['recommendations'])}
        empty={{ component: '', title: '', note: '', current: '', candidates: '', decision: 'SUSTAIN', rationale: '' }}
        cols={[{ key: 'component' }, { key: 'title' }, { key: 'current' }, { key: 'candidates' }, { key: 'decision', type: 'select', options: decisions }, { key: 'note', type: 'textarea' }, { key: 'rationale', type: 'textarea' }]} />
      <h4 className="ac-sub">{t('ac.sub.target')}</h4>
      <RowsEditor id={`dm-${domain}-pr`} rows={d.principles} t={t} disabled={!canEdit} onChange={v => set('principles')(v as DomainContent['principles'])} cols={[{ key: 'title' }, { key: 'statement', wide: true }]} />
      <LinesEditor id={`dm-${domain}-fd`} label={t('ac.f.futureDirections')} value={d.futureDirections} onChange={set('futureDirections')} disabled={!canEdit} />
      <TextField id={`dm-${domain}-td`} label={t('ac.f.targetDesign')} hint={t('ac.hint.lines')} value={d.targetDesign} onChange={set('targetDesign')} disabled={!canEdit} />
      {viewSelect('targetViewId')}
      <h4 className="ac-sub">{t('ac.f.addedComponents')}</h4>
      <RowsEditor id={`dm-${domain}-add`} rows={d.addedComponents} t={t} disabled={!canEdit} onChange={v => set('addedComponents')(v as DomainContent['addedComponents'])} cols={[{ key: 'name' }, { key: 'reason', wide: true }]} />
      <h4 className="ac-sub">{t('ac.f.crossDomain')}</h4>
      <p className="ac-hint">{t('ac.hint.crossDomain')}</p>
      <RowsEditor id={`dm-${domain}-x`} rows={d.crossDomain} t={t} disabled={!canEdit} onChange={v => set('crossDomain')(v as DomainContent['crossDomain'])}
        empty={{ domain: domainOpts[0]?.value || '', linkage: '' }} cols={[{ key: 'domain', type: 'select', options: domainOpts }, { key: 'linkage', wide: true }]} />
    </SectionCard>
  )
}

export function DomainsTab(p: TabProps & { options: Options | null }) {
  const [domain, setDomain] = useState<string>(p.cycle.domains[0] || '')
  return (
    <>
      <div className="ac-chips" role="group" aria-label={p.t('ac.f.domains')}>
        {p.cycle.domains.map(d => <button key={d} type="button" aria-pressed={domain === d} className={`ac-chip-btn ${domain === d ? 'ac-chip-on' : ''}`} onClick={() => setDomain(d)}>{p.t(`ac.domain.${d}`)}</button>)}
      </div>
      {domain && <DomainEditor key={domain} {...p} domain={domain} />}
    </>
  )
}

function RowsSection({ section, cols, title, help, p }: { section: 'trends' | 'emergingTech' | 'gaps' | 'changeImpact' | 'kpis'; cols: Col[]; title: string; help?: string; p: TabProps }) {
  const [rows, setRows] = useState<Row[]>(p.cycle.content[section] || [])
  return (
    <SectionCard title={title} help={help} canEdit={p.canEdit} t={p.t} onSave={() => p.save(section, rows)}>
      <RowsEditor id={`sec-${section}`} rows={rows} cols={cols} t={p.t} disabled={!p.canEdit} onChange={v => setRows(v as Row[])} />
    </SectionCard>
  )
}

export function FutureTab(p: TabProps) {
  return (
    <>
      <RowsSection p={p} section="trends" title={p.t('ac.sec.trends')} help={p.t('ac.sec_help.trends')} cols={[{ key: 'axis' }, { key: 'finding', wide: true }, { key: 'source' }]} />
      <RowsSection p={p} section="emergingTech" title={p.t('ac.sec.emergingTech')} cols={[{ key: 'technology' }, { key: 'useCase', wide: true }, { key: 'assessment', wide: true }]} />
    </>
  )
}

export function GapsTab(p: TabProps) {
  const domains = p.cycle.domains.map(d => ({ value: d, label: p.t(`ac.domain.${d}`) }))
  const cats = GAP_CATEGORIES.map(c => ({ value: c, label: p.t(`ac.gapcat.${c}`) }))
  const inits = [{ value: '', label: '—' }, ...p.cycle.content.initiatives.map(i => ({ value: i.name, label: i.name }))]
  return <RowsSection p={p} section="gaps" title={p.t('ac.sec.gaps')} help={p.t('ac.sec_help.gaps')}
    cols={[{ key: 'domain', type: 'select', options: domains }, { key: 'gap', type: 'textarea' }, { key: 'category', type: 'select', options: cats }, { key: 'solution', type: 'textarea' }, { key: 'impact', wide: true }, { key: 'initiative', type: 'select', options: inits }]} />
}

export function RequirementsTab(p: TabProps) {
  const [fb, setFb] = useState(p.cycle.content.feedback)
  const fcols: Col[] = [{ key: 'stakeholder' }, { key: 'item' }, { key: 'feedback', wide: true }]
  return (
    <>
      <RowsSection p={p} section="changeImpact" title={p.t('ac.sec.changeImpact')} help={p.t('ac.sec_help.changeImpact')} cols={[{ key: 'requirement' }, { key: 'change', wide: true }, { key: 'impact', wide: true }]} />
      <SectionCard title={p.t('ac.sec.feedback')} help={p.t('ac.sec_help.feedback')} canEdit={p.canEdit} t={p.t} onSave={() => p.save('feedback', fb)}>
        {(['buildingBlocks', 'attributes', 'viewpoints'] as const).map(g => (
          <div key={g}>
            <h4 className="ac-sub">{p.t(`ac.fb.${g}`)}</h4>
            <RowsEditor id={`fb-${g}`} rows={fb[g]} cols={fcols} t={p.t} disabled={!p.canEdit} onChange={v => setFb(x => ({ ...x, [g]: v as Row[] }))} />
          </div>
        ))}
      </SectionCard>
      <RowsSection p={p} section="kpis" title={p.t('ac.sec.kpis')} help={p.t('ac.sec_help.kpis')} cols={[{ key: 'code' }, { key: 'name', wide: true }, { key: 'target' }, { key: 'actual' }, { key: 'note', wide: true }]} />
    </>
  )
}
