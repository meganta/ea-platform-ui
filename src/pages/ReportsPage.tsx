import { useCallback, useEffect, useMemo, useState } from 'react'
import { isHiddenPath } from '../lib/hiddenModules'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../contexts/LangContext'
import { useAuth } from '../contexts/AuthContext'
import HelpTip from '../components/HelpTip'
import { getToken } from '../lib/api'
import { BENEFITS, STATUSES, money } from './finvalue/fvApi'
import { REVIEW_TYPES } from './designreview/designReviewApi'
import './repository/AssetProfile.css'
import './reports/Reports.css'
import { Panel, Hero, Donut, BarList, Columns, Timeline, Ring, COLORS, SERIES, Slice } from './reports/ReportVisuals'
import { monthly, yearMonths, countBy, pct, avgDays, onTime, latest, compact } from './reports/reportsModel'
import { reportOutline, monthItems, deckFileName, ReportDeckInput } from './reports/reportDeck'

// Reports read the records of the modules that own them (Financial Value,
// Design & RFP Reviews, EA Services); figures come from those modules' APIs.

const API = process.env.REACT_APP_API_URL || 'https://archmindworks.com/api/v1'
type T = (k: string) => string

function useApi() {
  return useMemo(() => {
    const headers = () => ({ Authorization: 'Bearer ' + (getToken() || '') })
    return {
      get: async (path: string) => {
        const res = await fetch(API + path, { headers: headers() })
        if (!res.ok) throw new Error(String(res.status))
        return res.json()
      },
      blob: async (path: string) => {
        const res = await fetch(API + path, { headers: headers() })
        if (!res.ok) throw new Error(String(res.status))
        const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers?.get?.('content-disposition') || '')?.[1]
        return { blob: await res.blob(), name: name ? decodeURIComponent(name) : null }
      },
      /** The report as a PowerPoint in the organization's template and style. */
      deck: async (outline: unknown, fileName: string) => {
        const res = await fetch(API + '/branding/decks/render', { method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ outline, fileName }) })
        if (!res.ok) throw new Error(String(res.status))
        const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers?.get?.('content-disposition') || '')?.[1]
        return { blob: await res.blob(), name: name ? decodeURIComponent(name) : `${fileName}.pptx` }
      },
    }
  }, [])
}

function save(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** CSV of the rows on screen (UTF-8 with BOM so Excel reads Arabic). */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (v: any) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return '﻿' + [header, ...rows].map(r => r.map(cell).join(',')).join('\n')
}
const csvDownload = (name: string, header: string[], rows: any[][]) => save(new Blob([toCsv(header, rows)], { type: 'text/csv;charset=utf-8' }), name)
const day = (d?: string | null) => (d ? String(d).slice(0, 10) : '')
const YEARS = (() => { const y = new Date().getFullYear(); return Array.from({ length: 6 }, (_, i) => String(y - i)) })()

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="rep-field"><label className="form-label" htmlFor={id}>{label}</label>{children}</div>
}
function State({ error, loading, t }: { error: string | null; loading: boolean; t: T }) {
  if (error) return <div className="rp-banner" role="alert">{error === '403' ? t('rep.no_access') : t('rep.error')}</div>
  if (loading) return <div className="ah-dim">{t('rep.loading')}</div>
  return null
}


/** Downloads the report on screen as a PowerPoint (built from the same figures). */
function DeckButton({ t, build, fileName, testId }: { t: T; build: () => ReportDeckInput; fileName: string; testId: string }) {
  const api = useApi()
  const [busy, setBusy] = useState(false); const [failed, setFailed] = useState(false)
  const run = () => {
    setBusy(true); setFailed(false)
    api.deck(reportOutline(build()), fileName).then(r => save(r.blob, r.name)).catch(() => setFailed(true)).finally(() => setBusy(false))
  }
  return (
    <span className="rep-deck">
      <button type="button" className="ah-link-btn" data-testid={testId} onClick={run} disabled={busy}>⬇ {busy ? t('rep.deck_busy') : t('rep.deck')}</button>
      <HelpTip text={t('rep.deck_help')} />
      {failed && <span className="rep-deck-err" role="alert">{t('rep.deck_failed')}</span>}
    </span>
  )
}
const subtitleOf = (chips: string[], t: T) => (chips.length ? `${t('rep.filtered_by')} ${chips.join(' · ')}` : t('rep.deck_all'))
const today = () => new Date().toISOString().slice(0, 10)

const pickToggle = (set: (v: string) => void, cur: string) => (k: string) => set(cur === k ? '' : k)
const pctText = (v: number | null) => (v === null ? '—' : `${v}%`)
function ActiveFilters({ chips, t, onClear }: { chips: string[]; t: T; onClear: () => void }) {
  if (!chips.length) return null
  return <div className="rep-active">{t('rep.filtered_by')} {chips.map(c => <span key={c} className="rep-chip">{c}</span>)}<button type="button" className="ah-link-btn" onClick={onClear}>{t('rep.clear')}</button></div>
}

// ── Savings & cost avoidance (Financial Value) ──────────────────────────────
// Stage groups of the opportunity lifecycle; each category of value is kept apart.
export const STAGES = ['POTENTIAL', 'PROGRESS', 'ACHIEVED', 'CLOSED'] as const
export function stageOf(status: string): string {
  if (['DISCOVERED', 'EVIDENCE_REQUIRED'].includes(status)) return 'POTENTIAL'
  if (['VALIDATED', 'BUSINESS_CASE_PREPARED', 'APPROVED', 'PLANNED', 'IN_EXECUTION'].includes(status)) return 'PROGRESS'
  if (['IMPLEMENTED', 'VERIFICATION', 'REALIZED', 'PARTIALLY_REALIZED'].includes(status)) return 'ACHIEVED'
  return 'CLOSED'
}
const STAGE_COLOR: Record<string, string> = { POTENTIAL: COLORS.muted, PROGRESS: COLORS.info, ACHIEVED: COLORS.good, CLOSED: COLORS.bad }

function SavingsReport({ t, isAR }: { t: T; isAR: boolean }) {
  const api = useApi(); const nav = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null); const [sum, setSum] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [benefit, setBenefit] = useState(''); const [status, setStatus] = useState(''); const [stage, setStage] = useState(''); const [source, setSource] = useState('')
  const [year, setYear] = useState(''); const [search, setSearch] = useState('')
  useEffect(() => {
    Promise.all([api.get('/financial-value/opportunities'), api.get('/financial-value/summary').catch(() => null)])
      .then(([o, s]) => { setRows(Array.isArray(o) ? o : o?.items || []); setSum(s) }).catch(e => setError(e.message))
  }, [api])
  const dateOf = (r: any) => r.recordedAt || r.createdAt || r.updatedAt
  const sourceOf = (r: any) => r.register?.savingSource || t(`fv.source.${r.sourceKind}`)
  const shown = (rows || []).filter(r => (!benefit || r.benefitType === benefit) && (!status || r.status === status) && (!stage || stageOf(r.status) === stage)
    && (!source || sourceOf(r) === source) && (!year || String(dateOf(r) || '').startsWith(year)) && (!search || String(r.title).toLowerCase().includes(search.toLowerCase())))
  const cur = sum?.currency || 'SAR'
  const value = (r: any) => (r.benefitType === 'COST_AVOIDANCE' ? r.costAvoidance : r.netAnnualSaving)
  const ca = (r: any) => (r.benefitType === 'COST_AVOIDANCE' ? r.costAvoidance || 0 : 0)
  const cash = (r: any) => (r.benefitType === 'CASH_SAVING' ? r.netAnnualSaving || 0 : 0)
  const total = (rs: any[], f: (r: any) => number) => rs.reduce((s, r) => s + f(r), 0)
  const achieved = shown.filter(r => stageOf(r.status) === 'ACHIEVED')
  const pipeline = shown.filter(r => ['POTENTIAL', 'PROGRESS'].includes(stageOf(r.status)))
  const cashMode = benefit === 'CASH_SAVING'
  const metric = cashMode ? cash : ca
  const dl = (path: string, fallback: string) => api.blob(`${path}?lang=${isAR ? 'AR' : 'EN'}`).then(r => save(r.blob, r.name || fallback)).catch(e => setError(e.message))
  const stages: Slice[] = STAGES.map(s => ({ key: s, label: t(`rep.sav.stage.${s}`), value: shown.filter(r => stageOf(r.status) === s).length, color: STAGE_COLOR[s] }))
  const bySource: Slice[] = countBy(shown.filter(r => stageOf(r.status) !== 'CLOSED'), sourceOf, metric).slice(0, 8).map((c, i) => ({ key: c.key, label: c.key, value: c.value, display: `${compact(c.value)} · ${c.n}`, color: SERIES[i % SERIES.length] }))
  const buckets = monthly(shown.filter(r => stageOf(r.status) !== 'CLOSED'), dateOf, r => stageOf(r.status), { weight: metric, max: 24 })
  const chips = [benefit && t(`fv.benefit.${benefit}`), status && t(`fv.status.${status}`), stage && t(`rep.sav.stage.${stage}`), source, year].filter(Boolean) as string[]
  const clear = () => { setBenefit(''); setStatus(''); setStage(''); setSource(''); setYear(''); setSearch('') }
  return (
    <div>
      <div className="rep-filters">
        <Field id="rep-sav-year" label={t('rep.year')}><select id="rep-sav-year" className="form-input" value={year} onChange={e => setYear(e.target.value)}><option value="">{t('rep.all')}</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></Field>
        <Field id="rep-sav-benefit" label={t('rep.sav.benefit')}><select id="rep-sav-benefit" className="form-input" value={benefit} onChange={e => setBenefit(e.target.value)}><option value="">{t('rep.all')}</option>{BENEFITS.map(b => <option key={b} value={b}>{t(`fv.benefit.${b}`)}</option>)}</select></Field>
        <Field id="rep-sav-status" label={t('rep.status')}><select id="rep-sav-status" className="form-input" value={status} onChange={e => setStatus(e.target.value)}><option value="">{t('rep.all')}</option>{STATUSES.map(s => <option key={s} value={s}>{t(`fv.status.${s}`)}</option>)}</select></Field>
        <Field id="rep-sav-search" label={t('rep.search')}><input id="rep-sav-search" className="form-input" value={search} onChange={e => setSearch(e.target.value)} /></Field>
        <div className="rep-actions">
          <button type="button" className="ah-link-btn" onClick={() => dl('/financial-value/reports/register.xlsx', 'opportunity-register.xlsx')}>⬇ {t('rep.sav.register')}</button>
          <button type="button" className="ah-link-btn" onClick={() => dl('/financial-value/reports/cost-avoidance.docx', 'cost-avoidance-report.docx')}>⬇ {t('rep.sav.avoid_doc')}</button>
          {rows && <DeckButton t={t} testId="rep-sav-deck" fileName={deckFileName(t('rep.tab.savings'), year || today())} build={() => ({
            title: t('rep.tab.savings'), isAR, subtitle: subtitleOf(chips, t), figuresTitle: t('rep.sav.hero'),
            figures: [
              { label: t(cashMode ? 'rep.sav.cash_impl' : 'rep.sav.avoid_impl'), value: money(total(achieved, metric), cur), note: t('rep.sav.hero_note').replace('{n}', String(achieved.length)) },
              { label: t(cashMode ? 'rep.sav.cash_open' : 'rep.sav.avoid_open'), value: money(total(pipeline, metric), cur), note: t('rep.sav.n_opps').replace('{n}', String(pipeline.length)) },
              { label: cashMode ? t('rep.sav.avoid_impl') : t('rep.sav.cash_impl'), value: money(total(achieved, cashMode ? ca : cash), cur) },
              { label: t('rep.sav.realized'), value: money(total(shown, r => r.realizedAmount || 0), cur) },
              { label: t('rep.sav.impl_rate'), value: pctText(pct(achieved.length, shown.length)) },
            ],
            charts: [
              { title: t('rep.sav.by_stage'), valueTitle: t('rep.sav.opps'), items: stages.filter(x => x.value > 0).map(x => ({ label: x.label, value: x.value })) },
              { title: t('rep.sav.by_source'), valueTitle: cur, items: bySource.map(x => ({ label: x.label, value: x.value })) },
              { title: t(cashMode ? 'rep.sav.timeline_cash' : 'rep.sav.timeline'), valueTitle: cur, items: monthItems(buckets, isAR) },
            ],
            table: { title: t('rep.sav.milestones'), columns: [t('rep.title_col'), t('rep.date'), t('rep.sav.source'), t('rep.status'), t('rep.sav.value')], rows: latest(achieved, dateOf, 15).map(r => [r.title, day(dateOf(r)), sourceOf(r), t(`fv.status.${r.status}`), money(value(r), cur)]) },
          })} />}
        </div>
      </div>
      <ActiveFilters chips={chips} t={t} onClear={clear} />
      <State error={error} loading={!rows && !error} t={t} />
      {rows && (
        <>
          <Hero testId="rep-sav-hero" eyebrow={t('rep.sav.hero')}
            big={{ label: t(cashMode ? 'rep.sav.cash_impl' : 'rep.sav.avoid_impl'), value: money(total(achieved, metric), cur) }}
            note={t('rep.sav.hero_note').replace('{n}', String(achieved.length))}
            kpis={[
              { label: t(cashMode ? 'rep.sav.cash_open' : 'rep.sav.avoid_open'), value: compact(total(pipeline, metric)), note: t('rep.sav.n_opps').replace('{n}', String(pipeline.length)) },
              { label: cashMode ? t('rep.sav.avoid_impl') : t('rep.sav.cash_impl'), value: compact(total(achieved, cashMode ? ca : cash)) },
              { label: t('rep.sav.realized'), value: compact(total(shown, r => r.realizedAmount || 0)), tone: 'good' },
              { label: t('rep.sav.impl_rate'), value: pctText(pct(achieved.length, shown.length)), note: t('rep.sav.impl_rate_note') },
              { label: t('rep.sav.avg'), value: compact(achieved.length ? total(achieved, metric) / achieved.length : null) },
            ]} />
          <div className="rep-grid">
            <Panel title={t('rep.sav.by_stage')} help={t('rep.sav.by_stage_help')} testId="rep-sav-stages">
              <Donut data={stages} centerValue={shown.length} centerLabel={t('rep.sav.opps')} onPick={pickToggle(setStage, stage)} active={stage} ariaLabel={t('rep.sav.by_stage')} />
            </Panel>
            <Panel title={t('rep.sav.by_source')} help={t('rep.sav.by_source_help')} testId="rep-sav-sources">
              <BarList data={bySource} onPick={pickToggle(setSource, source)} active={source} empty={t('rep.empty')} />
            </Panel>
          </div>
          <Panel title={t(cashMode ? 'rep.sav.timeline_cash' : 'rep.sav.timeline')} help={t('rep.sav.timeline_help')} className="rep-wide" testId="rep-sav-columns">
            <Columns buckets={buckets} isAR={isAR} format={compact} series={STAGES.filter(s => s !== 'CLOSED').map(s => ({ key: s, label: t(`rep.sav.stage.${s}`), color: STAGE_COLOR[s] }))}
              ariaLabel={t('rep.sav.timeline')} empty={t('rep.no_dates')} peakLabel={t('rep.peak_value')} />
          </Panel>
          <Panel title={t('rep.sav.milestones')} className="rep-wide">
            <Timeline testId="rep-sav-timeline" empty={t('rep.empty')} items={latest(achieved, dateOf, 8).map(r => ({
              id: r.id, date: day(dateOf(r)), title: r.title, color: STAGE_COLOR.ACHIEVED, chip: t(`fv.status.${r.status}`),
              meta: ` ${money(value(r), cur)} · ${sourceOf(r)}`, onOpen: isHiddenPath('/financial-value') ? undefined : () => nav(`/financial-value?opportunity=${r.id}`),
            }))} />
          </Panel>
        </>
      )}
      {rows && (
        <Panel title={t('rep.list')} className="rep-wide">
          <div className="rep-list-actions"><button type="button" className="ah-link-btn" onClick={() => csvDownload('savings.csv', [t('rep.title_col'), t('rep.date'), t('rep.sav.source'), t('rep.sav.benefit'), t('rep.status'), t('rep.sav.value'), t('rep.sav.request')], shown.map(r => [r.title, day(dateOf(r)), sourceOf(r), t(`fv.benefit.${r.benefitType}`), t(`fv.status.${r.status}`), value(r), (r.serviceRequests || []).map((q: any) => q.number).join(' ')]))}>⬇ {t('rep.csv')}</button></div>
          <div className="rp-table-wrap"><table className="ah-table" data-testid="rep-sav-table">
            <thead><tr><th>{t('rep.title_col')}</th><th>{t('rep.date')}</th><th>{t('rep.sav.source')}</th><th>{t('rep.sav.benefit')}</th><th>{t('rep.status')}</th><th>{t('rep.sav.value')}</th><th>{t('rep.sav.request')}</th></tr></thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.id}>
                  <td>{isHiddenPath('/financial-value') ? r.title : <button type="button" className="ah-link-btn" onClick={() => nav(`/financial-value?opportunity=${r.id}`)}>{r.title}</button>}</td>
                  <td className="rep-nowrap">{day(dateOf(r))}</td>
                  <td>{sourceOf(r)}</td><td>{t(`fv.benefit.${r.benefitType}`)}</td>
                  <td><span className={`rep-chip rep-s-${stageOf(r.status)}`}>{t(`fv.status.${r.status}`)}</span></td>
                  <td className="rep-num">{money(value(r), cur)}{r.benefitType === 'CASH_SAVING' && value(r) !== null ? <span className="ah-dim"> {t('rep.sav.per_year')}</span> : null}</td>
                  <td className="rep-nowrap">{(r.serviceRequests || []).length ? (r.serviceRequests as Array<{ id: string; number: string }>).map(q => <div key={q.id}><button type="button" className="ah-link-btn" dir="ltr" onClick={() => nav(`/ea-services?request=${q.id}`)}>{q.number}</button></div>) : <span className="ah-dim" title={t('rep.sav.no_request_help')}>—</span>}</td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={7} className="ah-dim">{t('rep.empty')}</td></tr>}
            </tbody>
          </table></div>
          <div className="ah-dim rep-count">{t('rep.shown').replace('{n}', String(shown.length))}</div>
        </Panel>
      )}
    </div>
  )
}

// ── Compliance reviews (Design & RFP Reviews) ───────────────────────────────
const VERDICTS = ['APPROVED', 'CONDITIONAL', 'NOT_APPROVED']
const VERDICT_COLOR: Record<string, string> = { APPROVED: COLORS.good, CONDITIONAL: COLORS.warn, NOT_APPROVED: COLORS.bad, NONE: COLORS.muted }
function ComplianceReport({ t, isAR }: { t: T; isAR: boolean }) {
  const api = useApi(); const nav = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState(''); const [type, setType] = useState(''); const [year, setYear] = useState(''); const [search, setSearch] = useState('')
  useEffect(() => { api.get('/design-reviews').then(d => setRows(Array.isArray(d) ? d : d?.items || [])).catch(e => setError(e.message)) }, [api])
  const vOf = (r: any) => r.verdict || 'NONE'
  const shown = (rows || []).filter(r => (!verdict || vOf(r) === verdict) && (!type || r.reviewType === type) && (!year || day(r.createdAt).startsWith(year))
    && (!search || String(r.title).toLowerCase().includes(search.toLowerCase())))
  const count = (v: string) => shown.filter(r => vOf(r) === v).length
  const decided = shown.filter(r => VERDICTS.includes(vOf(r))).length
  const sumOf = (k: string) => shown.reduce((s, r) => s + (Number(r.counts?.[k]) || 0), 0)
  const buckets = monthly(shown, r => r.createdAt, vOf, year ? { months: yearMonths(year) } : { max: 24 })
  const activeMonths = buckets.filter(b => b.total > 0).length
  const verdicts: Slice[] = [...VERDICTS, 'NONE'].map(v => ({ key: v, label: t(`rep.cmp.v.${v}`), value: count(v), color: VERDICT_COLOR[v] }))
  const byType: Slice[] = countBy(shown, r => r.reviewType).map((c, i) => ({ key: c.key, label: t(`dr.type.${c.key}`), value: c.n, color: SERIES[i % SERIES.length] }))
  const chips = [year, verdict && t(`rep.cmp.v.${verdict}`), type && t(`dr.type.${type}`)].filter(Boolean) as string[]
  const clear = () => { setVerdict(''); setType(''); setYear(''); setSearch('') }
  return (
    <div>
      <div className="rep-filters">
        <Field id="rep-cmp-year" label={t('rep.year')}><select id="rep-cmp-year" className="form-input" value={year} onChange={e => setYear(e.target.value)}><option value="">{t('rep.all')}</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></Field>
        <Field id="rep-cmp-verdict" label={t('rep.cmp.verdict')}><select id="rep-cmp-verdict" className="form-input" value={verdict} onChange={e => setVerdict(e.target.value)}><option value="">{t('rep.all')}</option>{[...VERDICTS, 'NONE'].map(v => <option key={v} value={v}>{t(`rep.cmp.v.${v}`)}</option>)}</select></Field>
        <Field id="rep-cmp-type" label={t('rep.type')}><select id="rep-cmp-type" className="form-input" value={type} onChange={e => setType(e.target.value)}><option value="">{t('rep.all')}</option>{REVIEW_TYPES.map(v => <option key={v} value={v}>{t(`dr.type.${v}`)}</option>)}</select></Field>
        <Field id="rep-cmp-search" label={t('rep.search')}><input id="rep-cmp-search" className="form-input" value={search} onChange={e => setSearch(e.target.value)} /></Field>
        {rows && <div className="rep-actions"><DeckButton t={t} testId="rep-cmp-deck" fileName={deckFileName(t('rep.tab.compliance'), year || today())} build={() => ({
          title: t('rep.tab.compliance'), isAR, subtitle: subtitleOf(chips, t), figuresTitle: t('rep.cmp.hero'),
          figures: [
            { label: t('rep.cmp.total'), value: shown.length },
            { label: t('rep.cmp.approval_rate'), value: pctText(pct(count('APPROVED'), decided)), note: t('rep.cmp.of_decided').replace('{n}', String(decided)) },
            { label: t('rep.cmp.conditional_rate'), value: pctText(pct(count('CONDITIONAL'), decided)) },
            ...VERDICTS.concat('NONE').map(v => ({ label: t(`rep.cmp.v.${v}`), value: count(v) })),
            ...['gaps', 'risks', 'recommendations'].map(k => ({ label: t(`rep.cmp.${k}`), value: sumOf(k) })),
          ],
          charts: [
            { title: t('rep.cmp.by_verdict'), valueTitle: t('rep.cmp.total'), items: verdicts.filter(x => x.value > 0).map(x => ({ label: x.label, value: x.value })) },
            { title: t('rep.cmp.by_type'), valueTitle: t('rep.cmp.total'), items: byType.map(x => ({ label: x.label, value: x.value })) },
            { title: t('rep.cmp.timeline'), valueTitle: t('rep.cmp.total'), items: monthItems(buckets, isAR) },
          ],
          table: { title: t('rep.cmp.milestones'), columns: [t('rep.title_col'), t('rep.type'), t('rep.date'), t('rep.cmp.verdict')], rows: latest(shown, r => r.createdAt, 15).map(r => [r.title, t(`dr.type.${r.reviewType}`), day(r.createdAt), t(`rep.cmp.v.${vOf(r)}`)]) },
        })} /></div>}
      </div>
      <ActiveFilters chips={chips} t={t} onClear={clear} />
      <State error={error} loading={!rows && !error} t={t} />
      {rows && (
        <>
          <Hero testId="rep-cmp-hero" eyebrow={t('rep.cmp.hero')} big={{ label: t('rep.cmp.total'), value: shown.length }}
            note={t('rep.cmp.hero_note').replace('{n}', activeMonths ? String(Math.round((shown.length / activeMonths) * 10) / 10) : '—')}
            kpis={[
              { label: t('rep.cmp.approval_rate'), value: pctText(pct(count('APPROVED'), decided)), note: t('rep.cmp.of_decided').replace('{n}', String(decided)), tone: 'good' },
              { label: t('rep.cmp.v.APPROVED'), value: count('APPROVED'), tone: 'good' },
              { label: t('rep.cmp.v.CONDITIONAL'), value: count('CONDITIONAL'), tone: 'warn' },
              { label: t('rep.cmp.v.NOT_APPROVED'), value: count('NOT_APPROVED'), tone: 'bad' },
              { label: t('rep.cmp.v.NONE'), value: count('NONE') },
            ]} />
          <div className="rep-grid rep-grid-3">
            <Panel title={t('rep.cmp.by_verdict')} help={t('rep.cmp.help')} testId="rep-cmp-verdicts">
              <Donut data={verdicts} centerValue={shown.length} centerLabel={t('rep.cmp.total')} onPick={pickToggle(setVerdict, verdict)} active={verdict} ariaLabel={t('rep.cmp.by_verdict')} />
            </Panel>
            <Panel title={t('rep.cmp.by_type')} testId="rep-cmp-types">
              <BarList data={byType} onPick={pickToggle(setType, type)} active={type} empty={t('rep.empty')} />
            </Panel>
            <Panel title={t('rep.cmp.findings')} help={t('rep.cmp.findings_help')}>
              <div className="rep-rings">
                <Ring value={pct(count('APPROVED'), decided)} label={t('rep.cmp.approval_rate')} color={COLORS.good} />
                <Ring value={pct(count('CONDITIONAL'), decided)} label={t('rep.cmp.conditional_rate')} color={COLORS.warn} />
              </div>
              <div className="rep-mini-stats">
                {['gaps', 'risks', 'recommendations'].map(k => <div key={k}><b>{sumOf(k)}</b><span>{t(`rep.cmp.${k}`)}</span></div>)}
              </div>
            </Panel>
          </div>
          <Panel title={t('rep.cmp.timeline')} help={t('rep.cmp.timeline_help')} className="rep-wide" testId="rep-cmp-columns">
            <Columns buckets={buckets} isAR={isAR} series={[...VERDICTS, 'NONE'].map(v => ({ key: v, label: t(`rep.cmp.v.${v}`), color: VERDICT_COLOR[v] }))}
              ariaLabel={t('rep.cmp.timeline')} empty={t('rep.no_dates')} peakLabel={t('rep.peak_count')} />
          </Panel>
          <Panel title={t('rep.cmp.milestones')} className="rep-wide">
            <Timeline testId="rep-cmp-timeline" empty={t('rep.empty')} items={latest(shown, r => r.createdAt, 8).map(r => ({
              id: r.id, date: day(r.createdAt), title: r.title, color: VERDICT_COLOR[vOf(r)], chip: t(`rep.cmp.v.${vOf(r)}`),
              meta: ` ${t(`dr.type.${r.reviewType}`)}`, onOpen: () => nav(`/design-reviews?review=${r.id}`),
            }))} />
          </Panel>
          <Panel title={t('rep.list')} className="rep-wide">
            <div className="rep-list-actions"><button type="button" className="ah-link-btn" onClick={() => csvDownload('compliance-reviews.csv', [t('rep.title_col'), t('rep.type'), t('rep.date'), t('rep.cmp.verdict'), t('rep.cmp.result')], shown.map(r => [r.title, t(`dr.type.${r.reviewType}`), day(r.createdAt), t(`rep.cmp.v.${vOf(r)}`), r.summary]))}>⬇ {t('rep.csv')}</button></div>
            <div className="rp-table-wrap"><table className="ah-table" data-testid="rep-cmp-table">
              <thead><tr><th>{t('rep.title_col')}</th><th>{t('rep.type')}</th><th>{t('rep.date')}</th><th>{t('rep.cmp.verdict')}</th><th>{t('rep.cmp.result')}</th></tr></thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.id}>
                    <td><button type="button" className="ah-link-btn" onClick={() => nav(`/design-reviews?review=${r.id}`)}>{r.title}</button></td>
                    <td>{t(`dr.type.${r.reviewType}`)}</td><td className="rep-nowrap">{day(r.createdAt)}</td>
                    <td><span className={`rep-chip rep-v-${vOf(r)}`}>{t(`rep.cmp.v.${vOf(r)}`)}</span></td>
                    <td className="ah-dim">{r.summary}</td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={5} className="ah-dim">{t('rep.empty')}</td></tr>}
              </tbody>
            </table></div>
            <div className="ah-dim rep-count">{t('rep.shown').replace('{n}', String(shown.length))}</div>
          </Panel>
        </>
      )}
    </div>
  )
}

// ── EA requests tracker (EA Services) ───────────────────────────────────────
const CATS = ['OPEN', 'DONE', 'CLOSED']
const CAT_COLOR: Record<string, string> = { OPEN: COLORS.info, DONE: COLORS.good, CLOSED: COLORS.muted }
function RequestsReport({ t, isAR }: { t: T; isAR: boolean }) {
  const api = useApi(); const nav = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null)
  const [year, setYear] = useState(String(new Date().getFullYear())); const [service, setService] = useState(''); const [cat, setCat] = useState(''); const [unitF, setUnitF] = useState('')
  const [overdue, setOverdue] = useState(false); const [search, setSearch] = useState('')
  const load = useCallback(() => {
    setRows(null); setError(null)
    api.get(`/ea-services/requests?scope=all${year ? `&year=${year}` : ''}`).then(d => setRows(d?.requests || [])).catch(e => setError(e.message))
  }, [api, year])
  useEffect(() => { load() }, [load])
  const catOf = (r: any) => (r.statusCategory === 'DONE' || r.statusCategory === 'CLOSED' ? r.statusCategory : 'OPEN')
  const services = useMemo(() => {
    const m = new Map<string, any>(); for (const r of rows || []) if (r.service) m.set(r.service.code, r.service)
    return [...m.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [rows])
  const unit = (r: any) => r.onBehalfOf?.organization || r.onBehalfOf?.name || ''
  const shown = (rows || []).filter(r => (!service || r.service?.code === service) && (!cat || catOf(r) === cat) && (!overdue || r.overdue) && (!unitF || unit(r) === unitF)
    && (!search || `${r.number} ${r.title}`.toLowerCase().includes(search.toLowerCase())))
  const svcName = (s: any) => (s ? `${s.code} · ${isAR ? s.nameAr : s.nameEn}` : '')
  const statusName = (r: any) => (isAR ? r.statusNameAr : r.statusNameEn)
  const done = shown.filter(r => catOf(r) === 'DONE')
  const ot = onTime(done, r => r.completedAt, r => r.dueAt)
  const open = shown.filter(r => catOf(r) === 'OPEN')
  const cats: Slice[] = CATS.map(c => ({ key: c, label: t(`rep.req.cat.${c}`), value: shown.filter(r => catOf(r) === c).length, color: CAT_COLOR[c] }))
  const bySvc: Slice[] = countBy(shown, r => r.service?.code).slice(0, 8).map(c => ({ key: c.key, label: svcName(services.find(s => s.code === c.key)) || c.key, value: c.n, color: COLORS.info }))
  const byUnit: Slice[] = countBy(shown, unit).slice(0, 8).map(c => ({ key: c.key, label: c.key, value: c.n, color: COLORS.teal }))
  const buckets = monthly(shown, r => r.createdAt, catOf, year ? { months: yearMonths(year) } : { max: 24 })
  const svcLabel = service ? svcName(services.find(s => s.code === service)) : ''
  const chips = [year, svcLabel, cat && t(`rep.req.cat.${cat}`), unitF, overdue ? t('rep.req.overdue') : ''].filter(Boolean) as string[]
  const clear = () => { setService(''); setCat(''); setUnitF(''); setOverdue(false); setSearch('') }
  return (
    <div>
      <div className="rep-filters">
        <Field id="rep-req-year" label={t('rep.year')}><select id="rep-req-year" className="form-input" value={year} onChange={e => setYear(e.target.value)}><option value="">{t('rep.all')}</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></Field>
        <Field id="rep-req-service" label={t('rep.req.service')}><select id="rep-req-service" className="form-input" value={service} onChange={e => setService(e.target.value)}><option value="">{t('rep.all')}</option>{services.map(s => <option key={s.code} value={s.code}>{svcName(s)}</option>)}</select></Field>
        <Field id="rep-req-cat" label={t('rep.status')}><select id="rep-req-cat" className="form-input" value={cat} onChange={e => setCat(e.target.value)}><option value="">{t('rep.all')}</option>{CATS.map(c => <option key={c} value={c}>{t(`rep.req.cat.${c}`)}</option>)}</select></Field>
        <Field id="rep-req-search" label={t('rep.search')}><input id="rep-req-search" className="form-input" value={search} onChange={e => setSearch(e.target.value)} /></Field>
        <label className="rep-check" htmlFor="rep-req-overdue"><input id="rep-req-overdue" type="checkbox" checked={overdue} onChange={e => setOverdue(e.target.checked)} /> {t('rep.req.overdue_only')}</label>
        {rows && <div className="rep-actions"><DeckButton t={t} testId="rep-req-deck" fileName={deckFileName(t('rep.tab.requests'), year || today())} build={() => ({
          title: t('rep.tab.requests'), isAR, subtitle: subtitleOf(chips, t), figuresTitle: t('rep.req.hero'),
          figures: [
            { label: t('rep.req.total'), value: shown.length },
            { label: t('rep.req.completion'), value: pctText(pct(done.length, shown.length)), note: t('rep.req.n_done').replace('{n}', String(done.length)) },
            { label: t('rep.req.on_time'), value: pctText(ot.pct), note: t('rep.req.of_due').replace('{n}', String(ot.of)) },
            { label: t('rep.req.avg_days'), value: avgDays(done, r => r.createdAt, r => r.completedAt) ?? '—', note: t('rep.req.days') },
            { label: t('rep.req.open_now'), value: open.length },
            { label: t('rep.req.overdue'), value: shown.filter(r => r.overdue).length },
          ],
          charts: [
            { title: t('rep.req.by_status'), valueTitle: t('rep.req.total'), items: cats.filter(x => x.value > 0).map(x => ({ label: x.label, value: x.value })) },
            { title: t('rep.req.by_service'), valueTitle: t('rep.req.total'), items: bySvc.map(x => ({ label: x.key, value: x.value })) },
            { title: t('rep.req.by_unit'), valueTitle: t('rep.req.total'), items: byUnit.map(x => ({ label: x.label, value: x.value })) },
            { title: t('rep.req.timeline'), valueTitle: t('rep.req.total'), items: monthItems(buckets, isAR) },
          ],
          table: { title: t('rep.req.milestones'), columns: [t('rep.req.number'), t('rep.title_col'), t('rep.req.service'), t('rep.req.unit'), t('rep.req.completed')], rows: latest(done, r => r.completedAt, 15).map(r => [r.number, r.title, svcName(r.service), unit(r), day(r.completedAt)]) },
        })} /></div>}
      </div>
      <ActiveFilters chips={chips} t={t} onClear={clear} />
      <State error={error} loading={!rows && !error} t={t} />
      {rows && (
        <>
          <Hero testId="rep-req-hero" eyebrow={t('rep.req.hero')} big={{ label: t('rep.req.total'), value: shown.length }}
            note={year ? t('rep.req.hero_note_year').replace('{year}', year) : t('rep.req.hero_note_all')}
            kpis={[
              { label: t('rep.req.completion'), value: pctText(pct(done.length, shown.length)), note: t('rep.req.n_done').replace('{n}', String(done.length)), tone: 'good' },
              { label: t('rep.req.on_time'), value: pctText(ot.pct), note: t('rep.req.of_due').replace('{n}', String(ot.of)) },
              { label: t('rep.req.avg_days'), value: avgDays(done, r => r.createdAt, r => r.completedAt) ?? '—', note: t('rep.req.days') },
              { label: t('rep.req.open_now'), value: open.length },
              { label: t('rep.req.overdue'), value: shown.filter(r => r.overdue).length, tone: 'bad' },
            ]} />
          <div className="rep-grid rep-grid-3">
            <Panel title={t('rep.req.by_status')} help={t('rep.req.help')} testId="rep-req-status">
              <Donut data={cats} centerValue={shown.length} centerLabel={t('rep.req.total')} onPick={pickToggle(setCat, cat)} active={cat} ariaLabel={t('rep.req.by_status')} />
            </Panel>
            <Panel title={t('rep.req.by_service')} testId="rep-req-services">
              <BarList data={bySvc} onPick={pickToggle(setService, service)} active={service} empty={t('rep.empty')} />
            </Panel>
            <Panel title={t('rep.req.by_unit')} testId="rep-req-units">
              <BarList data={byUnit} onPick={pickToggle(setUnitF, unitF)} active={unitF} empty={t('rep.empty')} />
            </Panel>
          </div>
          <Panel title={t('rep.req.timeline')} help={t('rep.req.timeline_help')} className="rep-wide" testId="rep-req-columns">
            <div className="rep-rings rep-rings-inline">
              <Ring value={pct(done.length, shown.length)} label={t('rep.req.completion')} color={COLORS.good} />
              <Ring value={ot.pct} label={t('rep.req.on_time')} color={COLORS.info} note={t('rep.req.of_due').replace('{n}', String(ot.of))} />
            </div>
            <Columns buckets={buckets} isAR={isAR} series={CATS.map(c => ({ key: c, label: t(`rep.req.cat.${c}`), color: CAT_COLOR[c] }))}
              ariaLabel={t('rep.req.timeline')} empty={t('rep.no_dates')} peakLabel={t('rep.peak_count')} />
          </Panel>
          <Panel title={t('rep.req.milestones')} className="rep-wide">
            <Timeline testId="rep-req-timeline" empty={t('rep.empty')} items={latest(done, r => r.completedAt, 8).map(r => ({
              id: r.id, date: day(r.completedAt), title: `${r.number} · ${r.title}`, color: CAT_COLOR.DONE, chip: svcName(r.service).split(' · ')[0],
              meta: ` ${unit(r)}${avgDays([r], x => x.createdAt, x => x.completedAt) !== null ? ` · ${t('rep.req.took').replace('{n}', String(avgDays([r], x => x.createdAt, x => x.completedAt)))}` : ''}`,
              onOpen: () => nav(`/ea-services?request=${r.id}`),
            }))} />
          </Panel>
          <Panel title={t('rep.list')} className="rep-wide">
            <div className="rep-list-actions"><button type="button" className="ah-link-btn" onClick={() => csvDownload(`ea-requests${year ? `-${year}` : ''}.csv`, [t('rep.req.number'), t('rep.title_col'), t('rep.req.service'), t('rep.req.unit'), t('rep.status'), t('rep.req.opened'), t('rep.req.completed'), t('rep.req.overdue')], shown.map(r => [r.number, r.title, svcName(r.service), unit(r), statusName(r), day(r.createdAt), day(r.completedAt), r.overdue ? '✓' : '']))}>⬇ {t('rep.csv')}</button></div>
            <div className="rp-table-wrap"><table className="ah-table" data-testid="rep-req-table">
              <thead><tr><th>{t('rep.req.number')}</th><th>{t('rep.title_col')}</th><th>{t('rep.req.service')}</th><th>{t('rep.req.unit')}</th><th>{t('rep.status')}</th><th>{t('rep.req.opened')}</th><th>{t('rep.req.completed')}</th></tr></thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.id}>
                    <td className="rep-nowrap">{r.number}</td>
                    <td><button type="button" className="ah-link-btn" onClick={() => nav(`/ea-services?request=${r.id}`)}>{r.title}</button></td>
                    <td>{svcName(r.service)}</td><td>{unit(r)}</td>
                    <td><span className={`rep-chip rep-c-${catOf(r)}`}>{statusName(r)}</span>{r.overdue && <span className="rep-chip rep-v-NOT_APPROVED">{t('rep.req.overdue')}</span>}</td>
                    <td className="rep-nowrap">{day(r.createdAt)}</td><td className="rep-nowrap">{day(r.completedAt)}</td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={7} className="ah-dim">{t('rep.empty')}</td></tr>}
              </tbody>
            </table></div>
            <div className="ah-dim rep-count">{t('rep.shown').replace('{n}', String(shown.length))}</div>
          </Panel>
        </>
      )}
    </div>
  )
}

export const REPORTS = [
  { key: 'savings', icon: '💰', perm: 'FinancialValue.View' },
  { key: 'compliance', icon: '✅', perm: 'DesignReview.View' },
  { key: 'requests', icon: '📋', perm: 'EaServices.View' },
] as const
export type ReportKey = typeof REPORTS[number]['key']

export default function ReportsPage({ report }: { report?: ReportKey }) {
  const { t, isAR } = useLang()
  const { hasPermission } = useAuth() as any
  const nav = useNavigate()
  const allowed = REPORTS.filter(r => !isHiddenPath(`/reports/${r.key}`) && (!hasPermission || hasPermission(r.perm)))
  const current = allowed.find(r => r.key === report)
  useEffect(() => { if (!report && allowed[0]) nav(`/reports/${allowed[0].key}`, { replace: true }) }, [report, allowed.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const shownKey = current?.key
  return (
    <div dir={isAR ? 'rtl' : 'ltr'} className="rep-page">
      <div className="page-header">
        <div className="rep-crumb ah-dim">📊 {t('rep.title')}</div>
        <div className="rep-title">{current ? `${current.icon} ${t(`rep.tab.${current.key}`)}` : t('rep.title')}<HelpTip text={t(current ? `rep.${current.key}.page_help` : 'rep.help')} /></div>
        <div className="ah-dim">{t(current ? `rep.${current.key}.subtitle` : 'rep.subtitle')}</div>
      </div>
      <div className="page-body">
        {report && !current ? <div className="rp-banner">{t('rep.no_access')}</div> : !allowed.length ? <div className="rp-banner">{t('rep.no_access')}</div> : (
          <>
            {shownKey === 'savings' && <SavingsReport t={t} isAR={isAR} />}
            {shownKey === 'compliance' && <ComplianceReport t={t} isAR={isAR} />}
            {shownKey === 'requests' && <RequestsReport t={t} isAR={isAR} />}
          </>
        )}
      </div>
    </div>
  )
}
