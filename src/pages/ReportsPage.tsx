import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../contexts/LangContext'
import { useAuth } from '../contexts/AuthContext'
import HelpTip from '../components/HelpTip'
import { getToken } from '../lib/api'
import { BENEFITS, STATUSES, money } from './finvalue/fvApi'
import { REVIEW_TYPES } from './designreview/designReviewApi'
import './repository/AssetProfile.css'
import './reports/Reports.css'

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

function Tile({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) {
  return <div className={`ah-tile ${tone}`}><div className="ah-tile-label">{label}</div><div className="ah-tile-value">{value}</div></div>
}
function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="rep-field"><label className="form-label" htmlFor={id}>{label}</label>{children}</div>
}
function State({ error, loading, t }: { error: string | null; loading: boolean; t: T }) {
  if (error) return <div className="rp-banner" role="alert">{error === '403' ? t('rep.no_access') : t('rep.error')}</div>
  if (loading) return <div className="ah-dim">{t('rep.loading')}</div>
  return null
}

// ── Savings & cost avoidance (Financial Value) ──────────────────────────────
function SavingsReport({ t, isAR }: { t: T; isAR: boolean }) {
  const api = useApi(); const nav = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null); const [sum, setSum] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [benefit, setBenefit] = useState(''); const [status, setStatus] = useState(''); const [search, setSearch] = useState('')
  useEffect(() => {
    Promise.all([api.get('/financial-value/opportunities'), api.get('/financial-value/summary')])
      .then(([o, s]) => { setRows(Array.isArray(o) ? o : o?.items || []); setSum(s) }).catch(e => setError(e.message))
  }, [api])
  const shown = (rows || []).filter(r => (!benefit || r.benefitType === benefit) && (!status || r.status === status) && (!search || String(r.title).toLowerCase().includes(search.toLowerCase())))
  const cur = sum?.currency || 'SAR'
  const value = (r: any) => (r.benefitType === 'COST_AVOIDANCE' ? r.costAvoidance : r.netAnnualSaving)
  const dl = (path: string, fallback: string) => api.blob(`${path}?lang=${isAR ? 'AR' : 'EN'}`).then(r => save(r.blob, r.name || fallback)).catch(e => setError(e.message))
  const ca = sum?.costAvoidance; const cs = sum?.cashSavings
  return (
    <div>
      {sum && (
        <>
          <div className="rp-card-title">{t('rep.tab.savings')}<HelpTip text={t('rep.sav.tiles_help')} /></div>
          <div className="stat-grid-4 rep-tiles" data-testid="rep-sav-tiles">
            <Tile label={t('rep.sav.avoid_impl')} value={money(ca?.IMPLEMENTED?.amount, cur)} tone="rep-good" />
            <Tile label={t('rep.sav.avoid_open')} value={money((ca?.POTENTIAL?.amount || 0) + (ca?.VALIDATED?.amount || 0) + (ca?.APPROVED?.amount || 0), cur)} />
            <Tile label={t('rep.sav.cash_impl')} value={money(cs?.IMPLEMENTED?.amount, cur)} />
            <Tile label={t('rep.sav.realized')} value={money(sum.realized?.amount, cur)} />
          </div>
        </>
      )}
      <div className="rep-filters">
        <Field id="rep-sav-benefit" label={t('rep.sav.benefit')}><select id="rep-sav-benefit" className="form-input" value={benefit} onChange={e => setBenefit(e.target.value)}><option value="">{t('rep.all')}</option>{BENEFITS.map(b => <option key={b} value={b}>{t(`fv.benefit.${b}`)}</option>)}</select></Field>
        <Field id="rep-sav-status" label={t('rep.status')}><select id="rep-sav-status" className="form-input" value={status} onChange={e => setStatus(e.target.value)}><option value="">{t('rep.all')}</option>{STATUSES.map(s => <option key={s} value={s}>{t(`fv.status.${s}`)}</option>)}</select></Field>
        <Field id="rep-sav-search" label={t('rep.search')}><input id="rep-sav-search" className="form-input" value={search} onChange={e => setSearch(e.target.value)} /></Field>
        <div className="rep-actions">
          <button type="button" className="ah-link-btn" onClick={() => dl('/financial-value/reports/register.xlsx', 'opportunity-register.xlsx')}>⬇ {t('rep.sav.register')}</button>
          <button type="button" className="ah-link-btn" onClick={() => dl('/financial-value/reports/cost-avoidance.docx', 'cost-avoidance-report.docx')}>⬇ {t('rep.sav.avoid_doc')}</button>
          <button type="button" className="ah-link-btn" onClick={() => csvDownload('savings.csv', [t('rep.title_col'), t('rep.sav.source'), t('rep.sav.benefit'), t('rep.status'), t('rep.sav.value')], shown.map(r => [r.title, t(`fv.source.${r.sourceKind}`), t(`fv.benefit.${r.benefitType}`), t(`fv.status.${r.status}`), value(r)]))}>⬇ {t('rep.csv')}</button>
        </div>
      </div>
      <State error={error} loading={!rows && !error} t={t} />
      {rows && (
        <div className="rp-table-wrap"><table className="ah-table" data-testid="rep-sav-table">
          <thead><tr><th>{t('rep.title_col')}</th><th>{t('rep.sav.source')}</th><th>{t('rep.sav.benefit')}</th><th>{t('rep.status')}</th><th>{t('rep.sav.value')}</th></tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id}>
                <td><button type="button" className="ah-link-btn" onClick={() => nav(`/financial-value?opportunity=${r.id}`)}>{r.title}</button></td>
                <td>{t(`fv.source.${r.sourceKind}`)}</td><td>{t(`fv.benefit.${r.benefitType}`)}</td><td>{t(`fv.status.${r.status}`)}</td>
                <td className="rep-num">{money(value(r), cur)}{r.benefitType === 'CASH_SAVING' && value(r) !== null ? <span className="ah-dim"> {t('rep.sav.per_year')}</span> : null}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={5} className="ah-dim">{t('rep.empty')}</td></tr>}
          </tbody>
        </table></div>
      )}
      {rows && <div className="ah-dim rep-count">{t('rep.shown').replace('{n}', String(shown.length))}</div>}
    </div>
  )
}

// ── Compliance reviews (Design & RFP Reviews) ───────────────────────────────
const VERDICTS = ['APPROVED', 'CONDITIONAL', 'NOT_APPROVED']
function ComplianceReport({ t }: { t: T }) {
  const api = useApi(); const nav = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState(''); const [type, setType] = useState(''); const [year, setYear] = useState(''); const [search, setSearch] = useState('')
  useEffect(() => { api.get('/design-reviews').then(d => setRows(Array.isArray(d) ? d : d?.items || [])).catch(e => setError(e.message)) }, [api])
  const shown = (rows || []).filter(r => (!verdict || (r.verdict || 'NONE') === verdict) && (!type || r.reviewType === type) && (!year || day(r.createdAt).startsWith(year))
    && (!search || String(r.title).toLowerCase().includes(search.toLowerCase())))
  const count = (v: string) => shown.filter(r => (r.verdict || 'NONE') === v).length
  return (
    <div>
      <div className="rp-card-title">{t('rep.tab.compliance')}<HelpTip text={t('rep.cmp.help')} /></div>
      <div className="stat-grid-4 rep-tiles" data-testid="rep-cmp-tiles">
        <Tile label={t('rep.cmp.total')} value={shown.length} />
        <Tile label={t('rep.cmp.v.APPROVED')} value={count('APPROVED')} tone="rep-good" />
        <Tile label={t('rep.cmp.v.CONDITIONAL')} value={count('CONDITIONAL')} tone="rep-warn" />
        <Tile label={t('rep.cmp.v.NOT_APPROVED')} value={count('NOT_APPROVED')} tone="rep-bad" />
      </div>
      <div className="rep-filters">
        <Field id="rep-cmp-year" label={t('rep.year')}><select id="rep-cmp-year" className="form-input" value={year} onChange={e => setYear(e.target.value)}><option value="">{t('rep.all')}</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></Field>
        <Field id="rep-cmp-verdict" label={t('rep.cmp.verdict')}><select id="rep-cmp-verdict" className="form-input" value={verdict} onChange={e => setVerdict(e.target.value)}><option value="">{t('rep.all')}</option>{[...VERDICTS, 'NONE'].map(v => <option key={v} value={v}>{t(`rep.cmp.v.${v}`)}</option>)}</select></Field>
        <Field id="rep-cmp-type" label={t('rep.type')}><select id="rep-cmp-type" className="form-input" value={type} onChange={e => setType(e.target.value)}><option value="">{t('rep.all')}</option>{REVIEW_TYPES.map(v => <option key={v} value={v}>{t(`dr.type.${v}`)}</option>)}</select></Field>
        <Field id="rep-cmp-search" label={t('rep.search')}><input id="rep-cmp-search" className="form-input" value={search} onChange={e => setSearch(e.target.value)} /></Field>
        <div className="rep-actions">
          <button type="button" className="ah-link-btn" onClick={() => csvDownload('compliance-reviews.csv', [t('rep.title_col'), t('rep.type'), t('rep.date'), t('rep.cmp.verdict'), t('rep.cmp.result')], shown.map(r => [r.title, t(`dr.type.${r.reviewType}`), day(r.createdAt), t(`rep.cmp.v.${r.verdict || 'NONE'}`), r.summary]))}>⬇ {t('rep.csv')}</button>
        </div>
      </div>
      <State error={error} loading={!rows && !error} t={t} />
      {rows && (
        <div className="rp-table-wrap"><table className="ah-table" data-testid="rep-cmp-table">
          <thead><tr><th>{t('rep.title_col')}</th><th>{t('rep.type')}</th><th>{t('rep.date')}</th><th>{t('rep.cmp.verdict')}</th><th>{t('rep.cmp.result')}</th></tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id}>
                <td><button type="button" className="ah-link-btn" onClick={() => nav(`/design-reviews?review=${r.id}`)}>{r.title}</button></td>
                <td>{t(`dr.type.${r.reviewType}`)}</td><td className="rep-nowrap">{day(r.createdAt)}</td>
                <td><span className={`rep-chip rep-v-${r.verdict || 'NONE'}`}>{t(`rep.cmp.v.${r.verdict || 'NONE'}`)}</span></td>
                <td className="ah-dim">{r.summary}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={5} className="ah-dim">{t('rep.empty')}</td></tr>}
          </tbody>
        </table></div>
      )}
      {rows && <div className="ah-dim rep-count">{t('rep.shown').replace('{n}', String(shown.length))}</div>}
    </div>
  )
}

// ── EA requests tracker (EA Services) ───────────────────────────────────────
const CATS = ['OPEN', 'DONE', 'CLOSED']
function RequestsReport({ t, isAR }: { t: T; isAR: boolean }) {
  const api = useApi(); const nav = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null)
  const [year, setYear] = useState(String(new Date().getFullYear())); const [service, setService] = useState(''); const [cat, setCat] = useState(''); const [overdue, setOverdue] = useState(false); const [search, setSearch] = useState('')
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
  const shown = (rows || []).filter(r => (!service || r.service?.code === service) && (!cat || catOf(r) === cat) && (!overdue || r.overdue)
    && (!search || `${r.number} ${r.title}`.toLowerCase().includes(search.toLowerCase())))
  const svcName = (s: any) => (s ? `${s.code} · ${isAR ? s.nameAr : s.nameEn}` : '')
  const unit = (r: any) => r.onBehalfOf?.organization || r.onBehalfOf?.name || ''
  const statusName = (r: any) => (isAR ? r.statusNameAr : r.statusNameEn)
  return (
    <div>
      <div className="rp-card-title">{t('rep.tab.requests')}<HelpTip text={t('rep.req.help')} /></div>
      <div className="stat-grid-5 rep-tiles" data-testid="rep-req-tiles">
        <Tile label={t('rep.req.total')} value={shown.length} />
        <Tile label={t('rep.req.cat.DONE')} value={shown.filter(r => catOf(r) === 'DONE').length} tone="rep-good" />
        <Tile label={t('rep.req.cat.OPEN')} value={shown.filter(r => catOf(r) === 'OPEN').length} />
        <Tile label={t('rep.req.cat.CLOSED')} value={shown.filter(r => catOf(r) === 'CLOSED').length} />
        <Tile label={t('rep.req.overdue')} value={shown.filter(r => r.overdue).length} tone="rep-bad" />
      </div>
      <div className="rep-filters">
        <Field id="rep-req-year" label={t('rep.year')}><select id="rep-req-year" className="form-input" value={year} onChange={e => setYear(e.target.value)}><option value="">{t('rep.all')}</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></Field>
        <Field id="rep-req-service" label={t('rep.req.service')}><select id="rep-req-service" className="form-input" value={service} onChange={e => setService(e.target.value)}><option value="">{t('rep.all')}</option>{services.map(s => <option key={s.code} value={s.code}>{svcName(s)}</option>)}</select></Field>
        <Field id="rep-req-cat" label={t('rep.status')}><select id="rep-req-cat" className="form-input" value={cat} onChange={e => setCat(e.target.value)}><option value="">{t('rep.all')}</option>{CATS.map(c => <option key={c} value={c}>{t(`rep.req.cat.${c}`)}</option>)}</select></Field>
        <Field id="rep-req-search" label={t('rep.search')}><input id="rep-req-search" className="form-input" value={search} onChange={e => setSearch(e.target.value)} /></Field>
        <label className="rep-check" htmlFor="rep-req-overdue"><input id="rep-req-overdue" type="checkbox" checked={overdue} onChange={e => setOverdue(e.target.checked)} /> {t('rep.req.overdue_only')}</label>
        <div className="rep-actions">
          <button type="button" className="ah-link-btn" onClick={() => csvDownload(`ea-requests${year ? `-${year}` : ''}.csv`, [t('rep.req.number'), t('rep.title_col'), t('rep.req.service'), t('rep.req.unit'), t('rep.status'), t('rep.req.opened'), t('rep.req.completed'), t('rep.req.overdue')], shown.map(r => [r.number, r.title, svcName(r.service), unit(r), statusName(r), day(r.createdAt), day(r.completedAt), r.overdue ? '✓' : '']))}>⬇ {t('rep.csv')}</button>
        </div>
      </div>
      <State error={error} loading={!rows && !error} t={t} />
      {rows && (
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
      )}
      {rows && <div className="ah-dim rep-count">{t('rep.shown').replace('{n}', String(shown.length))}</div>}
    </div>
  )
}

const REPORTS = [
  { key: 'savings', icon: '💰', perm: 'FinancialValue.View' },
  { key: 'compliance', icon: '✅', perm: 'DesignReview.View' },
  { key: 'requests', icon: '📋', perm: 'EaServices.View' },
]

export default function ReportsPage() {
  const { t, isAR } = useLang()
  const { hasPermission } = useAuth() as any
  const allowed = REPORTS.filter(r => !hasPermission || hasPermission(r.perm))
  const [active, setActive] = useState(allowed[0]?.key || 'savings')
  return (
    <div dir={isAR ? 'rtl' : 'ltr'} className="rep-page">
      <div className="page-header">
        <div className="rep-title">📊 {t('rep.title')}<HelpTip text={t('rep.help')} /></div>
        <div className="ah-dim">{t('rep.subtitle')}</div>
      </div>
      <div className="page-body">
        <div className="rep-tabs" role="tablist">
          {allowed.map(r => (
            <button key={r.key} type="button" role="tab" aria-selected={active === r.key} className={`rep-tab${active === r.key ? ' active' : ''}`} onClick={() => setActive(r.key)}>
              {r.icon} {t(`rep.tab.${r.key}`)}
            </button>
          ))}
        </div>
        {!allowed.length ? <div className="rp-banner">{t('rep.no_access')}</div> : (
          <div className="rp-card">
            {active === 'savings' && <SavingsReport t={t} isAR={isAR} />}
            {active === 'compliance' && <ComplianceReport t={t} />}
            {active === 'requests' && <RequestsReport t={t} isAR={isAR} />}
          </div>
        )}
      </div>
    </div>
  )
}
