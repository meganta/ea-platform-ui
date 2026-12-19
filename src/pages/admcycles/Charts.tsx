// Visual summaries for ADM cycles: cycle timeline, maturity heatmap, maturity bars, gap heatmap, score bars.
// Figures arrive computed (cyclesModel.ts / backend facts); these components only draw them.
import { CycleSummary, DomainMaturity, GAP_CATEGORIES } from './admCyclesApi'
import { gapMatrix, matText, maturityMatrix, moduleTotals, periodOf, shade, timelineLayout } from './cyclesModel'
import { Ltr } from './shared'

type T = (k: string) => string

const heat = (a: number) => ({ background: `rgba(37, 99, 235, ${(a * 0.8).toFixed(2)})`, color: a > 0.55 ? '#fff' : 'var(--text)' })
const fmt = (v: number | null) => (v === null ? '—' : String(v))

/** Cycles on a year axis; a bar opens its cycle. */
export function CycleTimeline({ cycles, onOpen, t }: { cycles: CycleSummary[]; onOpen: (id: string) => void; t: T }) {
  const { years, bars, todayPct } = timelineLayout(cycles)
  if (!cycles.length) return <p className="ac-muted">{t('ac.empty')}</p>
  return (
    <div className="ac-tl" role="list" aria-label={t('ac.dash.timeline')}>
      <div className="ac-tl-row ac-tl-axis" aria-hidden="true">
        <div className="ac-tl-label" />
        <div className="ac-tl-track">
          {years.map((y, i) => <span key={y} className="ac-tl-year" style={{ insetInlineStart: `${(i / years.length) * 100}%`, width: `${100 / years.length}%` }}><Ltr>{y}</Ltr></span>)}
        </div>
      </div>
      {cycles.map(c => {
        const b = bars.find(x => x.id === c.id)!
        const p = periodOf(c)
        return (
          <div key={c.id} className="ac-tl-row" role="listitem">
            <div className="ac-tl-label"><Ltr className="ac-code">{c.code}</Ltr> <span className="ac-tl-name" title={c.name}>{c.name}</span></div>
            <div className="ac-tl-track">
              {years.map((y, i) => <span key={y} className="ac-tl-grid" style={{ insetInlineStart: `${(i / years.length) * 100}%` }} aria-hidden="true" />)}
              {todayPct !== null && <span className="ac-tl-today" style={{ insetInlineStart: `${todayPct}%` }} title={t('ac.dash.today')} aria-hidden="true" />}
              <button type="button" className={`ac-tl-bar ac-st-${c.status} ${b.open ? 'ac-tl-open' : ''}`} style={{ insetInlineStart: `${b.startPct}%`, width: `${b.widthPct}%` }}
                onClick={() => onOpen(c.id)} title={`${c.code} · ${c.name} · ${p.start} – ${p.end || t('ac.dash.ongoing')}`}
                aria-label={`${c.code} ${c.name}: ${p.start} – ${p.end || t('ac.dash.ongoing')}, ${t(`ac.status.${c.status}`)}`} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Domains x cycles: average maturity now (and targeted) in each cycle. */
export function MaturityHeatmap({ cycles, onOpen, t }: { cycles: CycleSummary[]; onOpen: (id: string) => void; t: T }) {
  const m = maturityMatrix(cycles)
  if (!m.domains.length) return <p className="ac-muted">{t('ac.dash.no_maturity')}</p>
  return (
    <div className="ac-table-wrap">
      <table className="ac-heat">
        <thead><tr><th scope="col">{t('ac.f.domain')}</th>{m.cycles.map(c => <th key={c.id} scope="col"><button type="button" className="ac-btn ac-btn-link" title={c.name} onClick={() => onOpen(c.id)}><Ltr>{c.code}</Ltr></button></th>)}</tr></thead>
        <tbody>
          {m.domains.map(d => (
            <tr key={d}>
              <th scope="row">{t(`ac.domain.${d}`)}</th>
              {m.cycles.map(c => {
                const v = m.cell(c, d)
                return (
                  <td key={c.id} style={v?.current != null ? heat(shade(v.current, 5)) : undefined} title={v ? `${t('ac.f.maturity')} ${fmt(v.current)} · ${t('ac.f.target')} ${fmt(v.target)} · ${v.assessed}/${v.components}` : t('ac.dash.not_assessed')}>
                    {v && v.current !== null ? <Ltr><strong>{v.current}</strong>{v.target !== null && <span className="ac-heat-target"> → {v.target}</span>}</Ltr> : <span className="ac-muted">—</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ac-legend" aria-hidden="true"><span>0</span>{[1, 2, 3, 4, 5].map(n => <i key={n} style={heat(n / 5)} />)}<span>5</span> <span className="ac-muted">{t('ac.dash.maturity_legend')}</span></div>
    </div>
  )
}

/** One row per domain: current maturity bar and target marker on a 0-5 scale. */
export function MaturityBars({ rows, t, onDomain }: { rows: DomainMaturity[]; t: T; onDomain?: (d: string) => void }) {
  if (!rows.some(r => r.current !== null || r.target !== null)) return <p className="ac-muted">{t('ac.dash.no_maturity')}</p>
  return (
    <ul className="ac-mbars">
      {rows.map(r => (
        <li key={r.domain}>
          {onDomain ? <button type="button" className="ac-btn ac-btn-link ac-mbars-name" onClick={() => onDomain(r.domain)}>{t(`ac.domain.${r.domain}`)}</button> : <span className="ac-mbars-name">{t(`ac.domain.${r.domain}`)}</span>}
          <span className="ac-mbar" role="img" aria-label={`${t(`ac.domain.${r.domain}`)}: ${t('ac.f.maturity')} ${fmt(r.current)}, ${t('ac.f.target')} ${fmt(r.target)}`}>
            {[1, 2, 3, 4].map(n => <i key={n} className="ac-mbar-tick" style={{ insetInlineStart: `${n * 20}%` }} />)}
            {r.current !== null && <span className="ac-mbar-fill" style={{ width: `${(r.current / 5) * 100}%` }} />}
            {r.target !== null && <span className="ac-mbar-target" style={{ insetInlineStart: `${(r.target / 5) * 100}%` }} />}
          </span>
          <span className="ac-mbars-val"><Ltr>{matText(r.current, r.target)}</Ltr> <span className="ac-muted ac-small">({r.assessed}/{r.components})</span></span>
        </li>
      ))}
    </ul>
  )
}

/** Gaps by domain x how they close. */
export function GapHeatmap({ gaps, domains, t }: { gaps: Array<Record<string, string>>; domains: string[]; t: T }) {
  const g = gapMatrix(gaps, domains)
  if (!gaps.length) return <p className="ac-muted">{t('ac.no_rows')}</p>
  return (
    <div className="ac-table-wrap">
      <table className="ac-heat">
        <thead><tr><th scope="col">{t('ac.f.domain')}</th>{g.cols.map(c => <th key={c} scope="col">{t(`ac.gapcat_short.${c}`)}</th>)}<th scope="col">{t('ac.dash.total')}</th></tr></thead>
        <tbody>
          {g.rows.map(d => {
            const total = g.cols.reduce((a, c) => a + g.count(d, c), 0)
            return (
              <tr key={d}>
                <th scope="row">{t(`ac.domain.${d}`)}</th>
                {g.cols.map(c => { const n = g.count(d, c); return <td key={c} style={n ? heat(shade(n, g.max)) : undefined}>{n || <span className="ac-muted">·</span>}</td> })}
                <td><strong>{total}</strong></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export interface ScoreRow { key: string; rank: number | null; code: string; name: string; band: string | null; total: number | null; rejected: boolean }
/** Initiatives by their priority score (0-100), ranked first; a rejected one is shown greyed and not ranked. */
export function ScoreBars({ rows, t, onOpen, limit }: { rows: ScoreRow[]; t: T; onOpen?: (key: string) => void; limit?: number }) {
  const sorted = [...rows].sort((a, b) => (a.rejected ? 1 : 0) - (b.rejected ? 1 : 0) || (a.rank ?? 999) - (b.rank ?? 999))
  const shown = limit ? sorted.slice(0, limit) : sorted
  return (
    <ol className="ac-sbars">
      {shown.map(r => {
        const label = r.rejected ? t('ac.rejected_not_ranked') : `${r.band ? t(`ac.priority.${r.band}`) : t('ac.not_scored')}${r.total !== null ? ` · ${r.total}/100` : ''}`
        const inner = (
          <>
            <span className="ac-sbars-rank">{r.rank !== null && !r.rejected ? `#${r.rank}` : '–'}</span>
            <span className="ac-sbars-name"><Ltr className="ac-code">{r.code}</Ltr> <span dir="auto">{r.name}</span></span>
            <span className="ac-sbar"><span className={`ac-sbar-fill ac-band-${r.rejected ? 'REJECTED' : r.band || 'NONE'}`} style={{ width: `${r.total ?? 0}%` }} /></span>
            <span className="ac-sbars-val">{label}</span>
          </>
        )
        return <li key={r.key} className={r.rejected ? 'ac-sbars-rejected' : ''}>{onOpen ? <button type="button" className="ac-sbars-btn" onClick={() => onOpen(r.key)}>{inner}</button> : inner}</li>
      })}
    </ol>
  )
}

/** The module at a glance: totals, the cycles on a timeline, maturity across cycles, initiatives and gaps per cycle. */
export function ModuleDashboard({ cycles, onOpen, t }: { cycles: CycleSummary[]; onOpen: (id: string) => void; t: T }) {
  const s = moduleTotals(cycles)
  const ordered = [...cycles].sort((a, b) => periodOf(a).start.localeCompare(periodOf(b).start))
  const maxBar = Math.max(1, ...cycles.map(c => Math.max(c.facts?.initiatives.total || 0, c.facts?.gaps.total || 0)))
  const catTotal = GAP_CATEGORIES.reduce((a, c) => a + s.gapsByCategory[c], 0)
  return (
    <>
      <div className="stat-grid-4 ac-stats">
        <div className="ac-tile"><div className="ac-tile-n">{s.cycles}</div><div>{t('ac.dash.cycles')}</div><div className="ac-small">{s.completed} {t('ac.dash.completed')} · {s.running} {t('ac.dash.running')}</div></div>
        <div className="ac-tile"><div className="ac-tile-n">{s.initiatives}</div><div>{t('ac.ov.initiatives')}</div><div className="ac-small">{s.approved} {t('ac.ov.approved')}</div></div>
        <div className="ac-tile"><div className="ac-tile-n">{s.gaps}</div><div>{t('ac.ov.gaps')}</div></div>
        <div className="ac-tile"><div className="ac-tile-n"><Ltr>{`${s.issued}/${s.needed}`}</Ltr></div><div>{t('ac.ov.deliverables')}</div></div>
      </div>
      <section className="ac-card"><h3 className="ac-card-title">{t('ac.dash.timeline')}</h3><p className="ac-muted ac-small">{t('ac.dash.timeline_help')}</p><CycleTimeline cycles={ordered} onOpen={onOpen} t={t} /></section>
      <section className="ac-card"><h3 className="ac-card-title">{t('ac.dash.maturity')}</h3><p className="ac-muted ac-small">{t('ac.dash.maturity_help')}</p><MaturityHeatmap cycles={cycles} onOpen={onOpen} t={t} /></section>
      <div className="ac-grid ac-grid-2">
        <section className="ac-card">
          <h3 className="ac-card-title">{t('ac.dash.per_cycle')}</h3>
          <div className="ac-legend-row"><span className="ac-key ac-key-init" /> {t('ac.ov.initiatives')} <span className="ac-key ac-key-gap" /> {t('ac.ov.gaps')}</div>
          <ul className="ac-pairs">
            {ordered.map(c => (
              <li key={c.id}>
                <button type="button" className="ac-btn ac-btn-link" onClick={() => onOpen(c.id)} title={c.name}><Ltr>{c.code}</Ltr></button>
                <span className="ac-pair">
                  <span className="ac-pair-bar ac-key-init" style={{ width: `${((c.facts?.initiatives.total || 0) / maxBar) * 100}%` }} /><span className="ac-small">{c.facts?.initiatives.total || 0}</span>
                  <span className="ac-pair-bar ac-key-gap" style={{ width: `${((c.facts?.gaps.total || 0) / maxBar) * 100}%` }} /><span className="ac-small">{c.facts?.gaps.total || 0}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="ac-card">
          <h3 className="ac-card-title">{t('ac.dash.gap_closure')}</h3>
          {!catTotal ? <p className="ac-muted">{t('ac.no_rows')}</p> : (
            <>
              <div className="ac-stack" role="img" aria-label={GAP_CATEGORIES.map(c => `${t(`ac.gapcat_short.${c}`)} ${s.gapsByCategory[c]}`).join(', ')}>
                {GAP_CATEGORIES.map(c => s.gapsByCategory[c] ? <span key={c} className={`ac-stack-seg ac-cat-${c}`} style={{ width: `${(s.gapsByCategory[c] / catTotal) * 100}%` }} /> : null)}
              </div>
              <ul className="ac-legend-list">{GAP_CATEGORIES.map(c => <li key={c}><span className={`ac-key ac-cat-${c}`} /> {t(`ac.gapcat.${c}`)}: <strong>{s.gapsByCategory[c]}</strong></li>)}</ul>
            </>
          )}
        </section>
      </div>
    </>
  )
}
