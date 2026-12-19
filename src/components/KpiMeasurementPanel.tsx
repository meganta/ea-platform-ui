import { Fragment, useCallback, useEffect, useState } from 'react'
import HelpTip from './HelpTip'
import KpiEvidenceDialog from './KpiEvidenceDialog'
import KpiSourceEditor from './KpiSourceEditor'
import { useLang } from '../contexts/LangContext'
import KpiReportTemplateCard, { DECK_PERIODS } from './KpiReportTemplateCard'
import { KpiFrequency, KpiReport, KpiReportTemplate, KpiUnit, TrackedKpi, alignmentApi } from '../lib/strategy-alignment'

type T = (key: string) => string
const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), text)
const FREQUENCIES: KpiFrequency[] = ['MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL']
const MONTHS = Array.from({ length: 12 }, (_, i) => `M${String(i + 1).padStart(2, '0')}`)
const REPORT_PERIODS = [...MONTHS, 'Q1', 'Q2', 'Q3', 'Q4', 'H1', 'H2', 'Y']

/** The period a report most likely wants: the quarter that just ended. */
function lastQuarter(today = new Date()) { const q = Math.floor(today.getMonth() / 3); return q === 0 ? 'Q4' : `Q${q}` }

/**
 * KPI measurement for the KPIs an organization unit owns in the Repository (the EA department by default):
 * pick which are reported, record measures when each period ends (and monthly measures at any time),
 * and produce monthly / quarterly / half-yearly / annual reports.
 */
export default function KpiMeasurementPanel({ t, canEdit }: { t: T; canEdit: boolean }) {
  const { isAR } = useLang()
  const thisYear = new Date().getFullYear()
  const [units, setUnits] = useState<KpiUnit[]>([])
  const [unitId, setUnitId] = useState('')
  const [year, setYear] = useState(thisYear)
  const [kpis, setKpis] = useState<TrackedKpi[]>([])
  const [monthly, setMonthly] = useState<string | null>(null)
  const [period, setPeriod] = useState(lastQuarter())
  const [report, setReport] = useState<KpiReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [evidenceFor, setEvidenceFor] = useState<{ kpiId: string; period: string } | null>(null)
  const [template, setTemplate] = useState<KpiReportTemplate | null>(null)
  useEffect(() => { alignmentApi.units().then(list => { setUnits(list); if (list.length) setUnitId(list[0].id) }).catch((e: any) => setError(e.message)) }, [])
  const load = useCallback(() => unitId ? alignmentApi.kpis(unitId, year).then(setKpis).catch((e: any) => setError(e.message)) : Promise.resolve(), [unitId, year])
  useEffect(() => { load(); setReport(null) }, [load])
  const act = async (fn: () => Promise<unknown>, reload = true) => { setBusy(true); setError(''); try { await fn(); if (reload) await load() } catch (e: any) { setError(e.message) } finally { setBusy(false) } }
  const due = kpis.filter(k => k.reported).flatMap(k => k.schedule.filter(s => s.status === 'DUE'))
  const overdue = kpis.filter(k => k.reported).flatMap(k => k.schedule.filter(s => s.status === 'OVERDUE'))
  const save = (k: TrackedKpi, p: string, value: string) => { if ((k.measures[p]?.value || '') !== value) act(() => alignmentApi.measure(k.id, year, p, value)) }
  const evidenceKpi = evidenceFor && kpis.find(k => k.id === evidenceFor.kpiId)
  /** A measure field with its comment/evidence button (the count shows what is attached). */
  const measureField = (k: TrackedKpi, p: string, status?: string, dueDate?: string) => {
    const m = k.measures[p]
    const count = (m?.evidence?.length || 0) + (m?.note ? 1 : 0)
    const id = `kpi-${k.id}-${p}`
    const calc = k.calculated?.[p]
    return <div key={p} className={`kpi-period${status ? ` kpi-${status}` : ''}`} title={dueDate ? fill(t('strategy.kpi.due_on'), { date: dueDate }) : undefined}>
      <label htmlFor={id}>{t(`strategy.align.period.${p}`)}{status ? ` · ${t(`strategy.kpi.status.${status}`)}` : ''}</label>
      <div className="kpi-period-row">
        <input key={`${id}-${m?.value || ''}`} id={id} aria-label={`${k.name} ${t(`strategy.align.period.${p}`)}`} defaultValue={m?.value || ''} disabled={!canEdit} onBlur={e => save(k, p, e.target.value)} />
        {(canEdit || count > 0) && <button className={`kpi-evidence-button${count ? ' has-evidence' : ''}`} aria-label={fill(t('strategy.kpi.evidence.open'), { name: k.name, period: t(`strategy.align.period.${p}`), count })} title={t('strategy.kpi.evidence.title')} onClick={() => setEvidenceFor({ kpiId: k.id, period: p })}>📎{count ? ` ${count}` : '+'}</button>}
      </div>
      {calc && !m?.value && <div className="kpi-calculated" title={isAR ? calc.explanationAr : calc.explanationEn}>
        <small>{fill(t('strategy.kpi.src.records_give'), { value: calc.value })}</small>
        {canEdit && <button className="link-button" disabled={busy} aria-label={fill(t('strategy.kpi.src.use_label'), { name: k.name, period: t(`strategy.align.period.${p}`), value: calc.value })} onClick={() => act(() => alignmentApi.confirmCalculation(k.id, year, p))}>{t('strategy.kpi.src.use')}</button>}
      </div>}
    </div>
  }

  return <section className="kpi-panel">
    <div className="panel-head">
      <div><h2>{t('strategy.kpi.title')}<HelpTip text={t('strategy.kpi.help')} /></h2><p className="impact-note">{t('strategy.kpi.intro')}</p></div>
      <div className="panel-actions">
        <label htmlFor="kpi-unit">{t('strategy.kpi.unit')}<select id="kpi-unit" value={unitId} onChange={e => setUnitId(e.target.value)}>{units.map(u => <option key={u.id} value={u.id}>{u.name} ({u.kpis})</option>)}</select></label>
        <label htmlFor="kpi-year">{t('strategy.align.year')}<select id="kpi-year" value={year} onChange={e => setYear(Number(e.target.value))}>{[thisYear - 1, thisYear, thisYear + 1].map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      </div>
    </div>
    {error && <div role="alert" className="error">{error}</div>}
    {!units.length ? <p className="changes-empty">{t('strategy.kpi.no_units')}</p> : <>
      <div className="impact-totals">
        <div><strong>{kpis.filter(k => k.reported).length}</strong><span>{t('strategy.kpi.reported_count')}</span></div>
        <div><strong>{due.length}</strong><span>{t('strategy.kpi.due_count')}</span></div>
        <div><strong>{overdue.length}</strong><span>{t('strategy.kpi.overdue_count')}</span></div>
      </div>
      <div className="impact-table-wrap"><table className="kpi-table">
        <thead><tr>
          <th scope="col">{t('strategy.kpi.col.kpi')}</th><th scope="col">{t('strategy.kpi.col.reported')}</th><th scope="col">{t('strategy.kpi.col.frequency')}</th><th scope="col">{t('strategy.kpi.col.target')}</th><th scope="col">{t('strategy.kpi.col.measures')}<HelpTip text={t('strategy.kpi.measures_help')} /></th>
        </tr></thead>
        <tbody>{kpis.map(k => <Fragment key={k.id}>
          <tr className={k.reported ? '' : 'kpi-muted'} data-testid={`kpi-${k.id}`}>
            <td><strong>{k.name}</strong>{k.formula && <small className="kpi-formula">{k.formula}</small>}<KpiSourceEditor t={t} kpi={k} canEdit={canEdit} busy={busy} onSave={src => act(() => alignmentApi.tracking(k.id, { source: src }))} /></td>
            <td><input type="checkbox" aria-label={fill(t('strategy.kpi.reported_label'), { name: k.name })} checked={k.reported} disabled={!canEdit || busy} onChange={e => act(() => alignmentApi.tracking(k.id, { reported: e.target.checked }))} /></td>
            <td><select aria-label={fill(t('strategy.kpi.frequency_label'), { name: k.name })} value={k.frequency} disabled={!canEdit || busy} onChange={e => act(() => alignmentApi.tracking(k.id, { frequency: e.target.value as KpiFrequency }))}>{FREQUENCIES.map(f => <option key={f} value={f}>{t(`strategy.kpi.frequency.${f}`)}</option>)}</select></td>
            <td><input aria-label={fill(t('strategy.kpi.target_label'), { name: k.name })} defaultValue={k.target || ''} disabled={!canEdit} onBlur={e => { if (e.target.value !== (k.target || '')) act(() => alignmentApi.tracking(k.id, { target: e.target.value || null })) }} /></td>
            <td><div className="kpi-periods">{k.schedule.map(s => measureField(k, s.period, s.status, s.dueDate))}{k.frequency !== 'MONTHLY' && <button className="kpi-monthly-toggle" aria-expanded={monthly === k.id} onClick={() => setMonthly(monthly === k.id ? null : k.id)}>{t('strategy.kpi.monthly')}</button>}</div></td>
          </tr>
          {monthly === k.id && <tr className="kpi-monthly-row"><td colSpan={5}><div className="kpi-periods">{MONTHS.map(m => measureField(k, m))}</div></td></tr>}
        </Fragment>)}</tbody>
      </table></div>
      {!kpis.length && <p className="impact-note">{t('strategy.kpi.no_kpis')}</p>}

      <div className="kpi-report">
        <h3>{t('strategy.kpi.report')}<HelpTip text={t('strategy.kpi.report_help')} /></h3>
        <div className="panel-actions">
          <label htmlFor="kpi-period">{t('strategy.kpi.period')}<select id="kpi-period" value={period} onChange={e => { setPeriod(e.target.value); setReport(null) }}>{REPORT_PERIODS.map(p => <option key={p} value={p}>{t(`strategy.align.period.${p}`)}</option>)}</select></label>
          <button disabled={busy || !unitId} onClick={() => act(async () => setReport(await alignmentApi.report(unitId, year, period)), false)}>{t('strategy.kpi.show_report')}</button>
          <button disabled={busy || !unitId} onClick={() => act(() => alignmentApi.exportReport(unitId, year, period), false)}>{t('strategy.kpi.export_report')}</button>
          <button disabled={busy || !unitId || !template || !DECK_PERIODS.includes(period)} title={!template ? t('strategy.kpi.tpl.needed') : !DECK_PERIODS.includes(period) ? t('strategy.kpi.tpl.period_needed') : undefined} onClick={() => act(() => alignmentApi.exportReportDeck(unitId, year, period), false)}>{t('strategy.kpi.export_deck')}</button>
        </div>
        <KpiReportTemplateCard t={t} canEdit={canEdit} onChange={setTemplate} />
        {report && <>
          <p className="impact-note" role="status">{fill(t('strategy.kpi.report_summary'), { measured: report.measured, missing: report.missing })}</p>
          <div className="impact-table-wrap"><table>
            <thead><tr><th scope="col">{t('strategy.kpi.col.kpi')}</th><th scope="col">{t('strategy.kpi.col.target')}</th><th scope="col">{t('strategy.kpi.col.value')}</th><th scope="col">{t('strategy.kpi.col.previous')}</th><th scope="col">{t('strategy.kpi.col.trend')}</th><th scope="col">{t('strategy.kpi.col.on_target')}</th><th scope="col">{t('strategy.kpi.col.comments')}</th><th scope="col">{t('strategy.kpi.col.evidence')}</th></tr></thead>
            <tbody>{report.rows.map(r => <tr key={r.id} className={r.status === 'MISSING' ? 'kpi-missing' : ''}>
              <td>{r.name}</td><td>{r.target}{r.unit ? ` ${r.unit}` : ''}</td>
              <td>{r.value || t('strategy.kpi.not_measured')}{r.derived && <small> {t('strategy.kpi.from_monthly')}</small>}</td>
              <td>{r.previous}</td><td>{r.trend ? t(`strategy.kpi.trend.${r.trend}`) : ''}</td>
              <td>{r.onTarget === null ? '' : t(r.onTarget ? 'strategy.kpi.on_target' : 'strategy.kpi.off_target')}</td>
              <td className="kpi-report-notes">{(r.comments || []).map((c, i) => <p key={i}>{c.period !== report.period && <small>{t(`strategy.align.period.${c.period}`)}: </small>}{c.text}</p>)}</td>
              <td className="kpi-report-notes">{(r.evidence || []).map(e => <p key={e.id}>{e.period !== report.period && <small>{t(`strategy.align.period.${e.period}`)}: </small>}{e.kind === 'LINK'
                ? <a href={e.url} target="_blank" rel="noopener noreferrer">{e.name}</a>
                : <button className="link-button" disabled={busy} onClick={() => act(() => alignmentApi.downloadEvidence(r.id, report.year, e.period, e), false)}>{e.name}</button>}</p>)}</td>
            </tr>)}</tbody>
          </table></div>
        </>}
      </div>
    </>}
    {evidenceKpi && <KpiEvidenceDialog t={t} kpi={evidenceKpi} period={evidenceFor!.period} year={year} canEdit={canEdit} onClose={() => setEvidenceFor(null)} onChanged={async () => { await load(); if (report) setReport(await alignmentApi.report(unitId, year, report.period)) }} />}
  </section>
}
