import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { SeamAxis, SeamCheck, SeamDashboard as Dashboard, SeamGap, outputsApi } from './deliverablesApi'

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ''))
const tone = (v: number | null) => (v === null ? '' : v >= 80 ? 'do-ok' : v >= 50 ? 'do-warn' : 'do-bad')
const textTone = (v: number | null) => (v === null ? '' : v >= 80 ? 'sm-t-ok' : v >= 50 ? 'sm-t-warn' : 'sm-t-bad')

/** The DGA SEAM measure: where the organization stands on each axis from its documents and its ArchMind records today. */
export default function SeamDashboard({ onOpenOutput }: { onOpenOutput?: (code: string) => void }) {
  const { t, isAR } = useLang()
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError('')
    try { setData(await outputsApi.seam()) } catch (e: any) { setError(e?.message || t('seam.error')) }
  }, [t])
  useEffect(() => { load() }, [load])

  if (error) return <div className="dl-error" role="alert">{error}</div>
  if (!data) return <div className="dl-hint">{t('seam.loading')}</div>
  const weakest = data.axes.find(a => a.code === data.summary.weakest)

  return (
    <div className="do-wrap">
      <div className="do-head">
        <div>
          <h2 className="do-title">{t('seam.title')} <HelpTip text={t('seam.help')} /></h2>
          <p className="dl-subtitle">{t('seam.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={load}>{t('seam.refresh')}</button>
      </div>

      <div className="stat-grid-3 do-tiles">
        <Tile label={t('seam.overall')} value={data.summary.overall === null ? '—' : `${data.summary.overall}%`} />
        <Tile label={t('seam.weakest')} value={weakest ? `${weakest.no}. ${isAR ? weakest.ar : weakest.en}` : '—'} small />
        <Tile label={t('seam.gaps_total')} value={String(data.axes.reduce((n, a) => n + a.gaps.length, 0))} />
      </div>
      <p className="dl-hint">{t('seam.level_note')}</p>

      <section className="do-card" aria-labelledby="seam-levels">
        <h3 id="seam-levels" className="do-h3">{t('seam.levels')} <HelpTip text={t('seam.levels_help')} /></h3>
        <ol className="sm-levels">
          {data.levels.map(l => (
            <li key={l.level} className="sm-level" data-testid={`level-${l.level}`}>
              <span className="sm-level-no">{l.level}</span>
              <div>
                <div className="sm-level-meta"><span>{l.from === l.to ? l.from : `${l.from}-${l.to}`}</span> · <span>{isAR ? l.durationAr : l.durationEn}</span> · <span className={`do-badge ${l.outcome === 'REPORT' ? 'do-annual' : 'sm-cert'}`}>{t(`seam.outcome.${l.outcome}`)}</span></div>
                <div className="dl-summary">{isAR ? l.ar : l.en}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="sm-axes">
        {data.axes.map(a => <AxisCard key={a.code} axis={a} open={open === a.code} onToggle={() => setOpen(open === a.code ? null : a.code)} onOpenOutput={onOpenOutput} />)}
      </div>
    </div>
  )
}

function Tile({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return <div className="do-tile"><div className={`do-tile-value${small ? ' sm-tile-small' : ''}`}>{value}</div><div className="do-tile-label">{label}</div></div>
}

function Meter({ value, label }: { value: number | null; label: string }) {
  const { t } = useLang()
  return (
    <div className="sm-meter">
      <div className="sm-meter-label"><span>{label}</span><span className="do-bar-num">{value === null ? t('seam.not_measured') : `${value}%`}</span></div>
      <span className="do-bar-track" role="img" aria-label={`${label}: ${value === null ? t('seam.not_measured') : `${value}%`}`}><span className={`do-bar-fill ${tone(value)}`} style={{ width: `${value ?? 0}%` }} /></span>
    </div>
  )
}

function AxisCard({ axis, open, onToggle, onOpenOutput }: { axis: SeamAxis; open: boolean; onToggle: () => void; onOpenOutput?: (code: string) => void }) {
  const { t, isAR } = useLang()
  return (
    <section className="do-card sm-axis" data-testid={`axis-${axis.code}`} aria-labelledby={`sm-${axis.code}`}>
      <div className="sm-axis-head">
        <span className="dl-number">{axis.no}</span>
        <h3 id={`sm-${axis.code}`} className="do-h3 sm-axis-title">{isAR ? axis.ar : axis.en}</h3>
        <span className={`sm-score ${textTone(axis.achievement)}`} data-testid={`achievement-${axis.code}`}>{axis.achievement === null ? '—' : `${axis.achievement}%`}</span>
      </div>
      <p className="dl-summary">{isAR ? axis.descAr : axis.descEn}</p>
      <Meter label={fill(t('seam.documents'), { uploaded: axis.documents.uploaded, approved: axis.documents.approved, total: axis.documents.total })} value={axis.documents.score} />
      <Meter label={fill(t('seam.tool'), { measured: axis.tool.measured, total: axis.tool.checks.length })} value={axis.tool.score} />
      <button type="button" className="dl-link" aria-expanded={open} onClick={onToggle}>{open ? t('seam.hide') : fill(t('seam.show'), { gaps: axis.gaps.length })}</button>
      {open && (
        <div className="sm-detail">
          <h4 className="sm-h4">{t('seam.outputs')} <HelpTip text={t('seam.outputs_help')} /></h4>
          <ul className="sm-list">
            {axis.documents.outputs.map(o => (
              <li key={o.code}>
                <button type="button" className="dl-link" onClick={() => onOpenOutput?.(o.code)}>{o.code}</button>
                <span className="do-dim">{!o.exists ? t('seam.out.missing') : `${o.completeness ?? 0}%`}{o.approved ? ` · ${t('seam.out.approved')}` : ''}</span>
              </li>
            ))}
          </ul>
          <h4 className="sm-h4">{t('seam.checks')} <HelpTip text={t('seam.checks_help')} /></h4>
          <div className="do-table-wrap">
            <table className="do-table">
              <thead><tr><th>{t('seam.check')}</th><th>{t('seam.value')}</th><th>{t('seam.target')}</th><th>{t('seam.reached')}</th></tr></thead>
              <tbody>{axis.tool.checks.map(c => <CheckRow key={c.key} check={c} />)}</tbody>
            </table>
          </div>
          <h4 className="sm-h4">{t('seam.gaps')}</h4>
          {axis.gaps.length === 0 ? <p className="dl-ok">{t('seam.no_gaps')}</p> : (
            <ul className="sm-gaps">{axis.gaps.map((g, i) => <GapRow key={`${g.kind}-${g.code}-${i}`} gap={g} onOpenOutput={onOpenOutput} />)}</ul>
          )}
        </div>
      )}
    </section>
  )
}

const show = (v: number | null | undefined, unit?: string) => (v === null || v === undefined ? null : unit === 'PCT' ? `${v}%` : String(v))

function CheckRow({ check }: { check: SeamCheck }) {
  const { t, isAR } = useLang()
  const value = show(check.value, check.unit)
  return (
    <tr data-testid={`check-${check.key}`}>
      <td><a className="do-src" href={check.route}>{isAR ? check.ar : check.en}</a></td>
      <td>{value ?? <span className="do-dim">{t('seam.not_measured')}</span>}</td>
      <td className="do-dim">{show(check.target, check.unit)}</td>
      <td>{check.ratio === null ? '—' : <span className={textTone(Math.round(check.ratio * 100))}>{Math.round(check.ratio * 100)}%</span>}</td>
    </tr>
  )
}

function GapRow({ gap, onOpenOutput }: { gap: SeamGap; onOpenOutput?: (code: string) => void }) {
  const { t, isAR } = useLang()
  const name = isAR ? gap.ar : gap.en
  if (gap.kind === 'TOOL_BELOW_TARGET') {
    return (
      <li className="sm-gap">
        <span className="do-badge sm-gap-tool">{t('seam.gap.TOOL_BELOW_TARGET')}</span> {name} <span className="do-dim">({fill(t('seam.of_target'), { value: show(gap.value, gap.unit) ?? '—', target: show(gap.target, gap.unit) ?? '' })})</span>
        <div className="do-gap-how">{isAR ? gap.closeAr : gap.closeEn} {gap.route && <a className="do-src" href={gap.route}>{t('seam.go_to')} {isAR ? '←' : '→'}</a>}</div>
      </li>
    )
  }
  return (
    <li className="sm-gap">
      <span className="do-badge">{t(`seam.gap.${gap.kind}`)}</span> <button type="button" className="dl-link" onClick={() => onOpenOutput?.(gap.code)}>{gap.code} {name}</button>
      {gap.kind === 'OUTPUT_INCOMPLETE' && <span className="do-dim"> ({gap.completeness ?? 0}%)</span>}
    </li>
  )
}
