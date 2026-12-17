import React from 'react'
import HelpTip from '../../components/HelpTip'
import { Bucket, monthLabel, peak } from './reportsModel'

// Shared visuals of the Reports pages. Each takes figures already counted by
// reportsModel; none of them computes or rounds a business value itself.

export const COLORS = {
  good: '#1F8A5B', info: '#0369A1', warn: '#D97706', bad: '#C2410C', muted: '#94A3B8', violet: '#7C3AED', teal: '#0E7490',
}
export const SERIES = [COLORS.info, COLORS.teal, COLORS.violet, COLORS.warn, COLORS.good, COLORS.bad, COLORS.muted]

export type Slice = { key: string; label: string; value: number; color: string; display?: string }

export function Panel({ title, help, children, className = '', testId }: { title: string; help?: string; children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <section className={`rv-panel ${className}`} data-testid={testId}>
      <h3 className="rv-panel-title">{title}{help && <HelpTip text={help} />}</h3>
      {children}
    </section>
  )
}

export type Kpi = { label: string; value: string | number; note?: string; tone?: 'good' | 'warn' | 'bad' | '' }
/** The report's headline band: one large figure and the supporting KPIs. */
export function Hero({ eyebrow, big, note, kpis, testId }: { eyebrow: string; big: Kpi; note?: string; kpis: Kpi[]; testId?: string }) {
  return (
    <div className="rv-hero" data-testid={testId}>
      <div className="rv-hero-main">
        <div className="rv-eyebrow">{eyebrow}</div>
        <div className="rv-big">{big.value}</div>
        <div className="rv-big-label">{big.label}</div>
        {note && <div className="rv-hero-note">{note}</div>}
      </div>
      <div className="rv-hero-kpis">
        {kpis.map(k => (
          <div key={k.label} className={`rv-kpi${k.tone ? ` rv-${k.tone}` : ''}`}>
            <div className="rv-kpi-value">{k.value}</div>
            <div className="rv-kpi-label">{k.label}</div>
            {k.note && <div className="rv-kpi-note">{k.note}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A progress ring for a rate (0-100). Null = not measurable. */
export function Ring({ value, label, color = COLORS.info, note }: { value: number | null; label: string; color?: string; note?: string }) {
  const r = 34, c = 2 * Math.PI * r, v = value === null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div className="rv-ring">
      <svg viewBox="0 0 84 84" width="84" height="84" role="img" aria-label={`${label}: ${value === null ? '—' : value + '%'}`}>
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--navy-mid)" strokeWidth="9" />
        <circle cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 42 42)" />
        <text x="42" y="47" textAnchor="middle" className="rv-ring-text">{value === null ? '—' : `${value}%`}</text>
      </svg>
      <div><div className="rv-ring-label">{label}</div>{note && <div className="rv-kpi-note">{note}</div>}</div>
    </div>
  )
}

/** Share of a whole by category; a slice or legend row can be picked to filter. */
export function Donut({ data, centerValue, centerLabel, onPick, active, ariaLabel }: { data: Slice[]; centerValue: string | number; centerLabel: string; onPick?: (key: string) => void; active?: string; ariaLabel: string }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  const r = 54, c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="rv-donut">
      <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={ariaLabel}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--navy-mid)" strokeWidth="18" />
        {total > 0 && data.filter(d => d.value > 0).map(d => {
          const len = (d.value / total) * c
          const el = <circle key={d.key} cx="70" cy="70" r={r} fill="none" stroke={d.color} strokeWidth={active === d.key ? 22 : 18} strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${c}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)"><title>{`${d.label}: ${d.display ?? d.value}`}</title></circle>
          offset += len
          return el
        })}
        <text x="70" y="70" textAnchor="middle" className="rv-donut-value">{centerValue}</text>
        <text x="70" y="88" textAnchor="middle" className="rv-donut-label">{centerLabel}</text>
      </svg>
      <ul className="rv-legend">
        {data.map(d => {
          const share = total > 0 ? Math.round((d.value / total) * 100) : 0
          const body = <><span className="rv-sw" style={{ background: d.color }} /><span className="rv-legend-label">{d.label}</span><span className="rv-legend-n">{d.display ?? d.value}</span><span className="rv-legend-p">{share}%</span></>
          return <li key={d.key}>{onPick ? <button type="button" className={`rv-legend-btn${active === d.key ? ' active' : ''}`} aria-pressed={active === d.key} onClick={() => onPick(d.key)}>{body}</button> : <div className="rv-legend-btn">{body}</div>}</li>
        })}
      </ul>
    </div>
  )
}

/** Ranked horizontal bars; a bar can be picked to filter. */
export function BarList({ data, onPick, active, empty }: { data: Slice[]; onPick?: (key: string) => void; active?: string; empty: string }) {
  const max = Math.max(0, ...data.map(d => d.value))
  if (!data.length) return <div className="ah-dim">{empty}</div>
  return (
    <ul className="rv-bars">
      {data.map(d => {
        const inner = (
          <>
            <div className="rv-bar-head"><span className="rv-bar-label">{d.label}</span><span className="rv-bar-n">{d.display ?? d.value}</span></div>
            <div className="rv-bar-track"><div className="rv-bar-fill" style={{ width: `${max > 0 ? Math.max((d.value / max) * 100, d.value > 0 ? 2 : 0) : 0}%`, background: d.color }} /></div>
          </>
        )
        return <li key={d.key}>{onPick ? <button type="button" className={`rv-bar-btn${active === d.key ? ' active' : ''}`} aria-pressed={active === d.key} onClick={() => onPick(d.key)}>{inner}</button> : <div className="rv-bar-btn">{inner}</div>}</li>
      })}
    </ul>
  )
}

/** Monthly stacked columns: how the work moved over time. */
export function Columns({ buckets, series, isAR, format = v => String(v), ariaLabel, empty, peakLabel }: { buckets: Bucket[]; series: { key: string; label: string; color: string }[]; isAR: boolean; format?: (v: number) => string; ariaLabel: string; empty: string; peakLabel: string }) {
  const max = Math.max(0, ...buckets.map(b => b.total))
  if (!buckets.length || max === 0) return <div className="ah-dim">{empty}</div>
  const top = peak(buckets)
  const yearStarts = new Set(buckets.filter((b, i) => i === 0 || b.month.endsWith('-01')).map(b => b.month))
  return (
    <div className="rv-cols-wrap">
      <ul className="rv-legend rv-legend-inline" aria-hidden="true">
        {series.map(s => <li key={s.key}><span className="rv-sw" style={{ background: s.color }} />{s.label}</li>)}
      </ul>
      <div className="rv-cols" role="img" aria-label={ariaLabel}>
        {buckets.map(b => (
          <div key={b.month} className={`rv-col${top?.month === b.month ? ' rv-col-peak' : ''}`} title={`${monthLabel(b.month, isAR)}: ${format(b.total)}${series.map(s => (b.parts[s.key] ? `\n${s.label}: ${format(b.parts[s.key])}` : '')).join('')}`}>
            <div className="rv-col-total">{b.total > 0 ? format(b.total) : ''}</div>
            <div className="rv-col-bar" style={{ height: `${(b.total / max) * 100}%` }}>
              {series.map(s => (b.parts[s.key] ? <div key={s.key} style={{ height: `${(b.parts[s.key] / b.total) * 100}%`, background: s.color }} /> : null))}
            </div>
            <div className="rv-col-label">{monthLabel(b.month, isAR, yearStarts.has(b.month))}</div>
          </div>
        ))}
      </div>
      {top && <div className="rv-peak-note">▲ {peakLabel.replace('{month}', monthLabel(top.month, isAR)).replace('{n}', format(top.total))}</div>}
    </div>
  )
}

export type Milestone = { id: string; date: string; title: string; meta?: string; chip?: string; color: string; onOpen?: () => void }
/** Vertical timeline of the latest records, newest first. */
export function Timeline({ items, empty, testId }: { items: Milestone[]; empty: string; testId?: string }) {
  if (!items.length) return <div className="ah-dim">{empty}</div>
  return (
    <ol className="rv-timeline" data-testid={testId}>
      {items.map(m => (
        <li key={m.id} className="rv-tl-item">
          <span className="rv-tl-dot" style={{ borderColor: m.color }} aria-hidden="true" />
          <div className="rv-tl-date">{m.date}</div>
          <div className="rv-tl-body">
            {m.onOpen ? <button type="button" className="ah-link-btn rv-tl-title" onClick={m.onOpen}>{m.title}</button> : <div className="rv-tl-title">{m.title}</div>}
            <div className="rv-tl-meta">{m.chip && <span className="rv-tl-chip" style={{ background: m.color }}>{m.chip}</span>}{m.meta}</div>
          </div>
        </li>
      ))}
    </ol>
  )
}
