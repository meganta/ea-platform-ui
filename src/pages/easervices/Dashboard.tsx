import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { Figures, Summary, easvcApi, nm } from './easvcApi'
import { fill } from './shared'

/** Service level figures (S09): open, overdue, on time, average days, satisfaction - totals and per service. */
export default function Dashboard() {
  const { t, isAR } = useLang()
  const [s, setS] = useState<Summary | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { easvcApi.summary().then(setS).catch(e => setError(e.message)) }, [])
  if (error) return <div role="alert" className="es-error">{t('es.load_failed')}: {error}</div>
  if (!s) return <p>{t('es.loading')}</p>
  const onTime = (f: Figures) => (f.onTime.of ? fill(t('es.dash.on_time_value'), { met: f.onTime.met, of: f.onTime.of }) : t('es.dash.none'))
  const sat = (f: Figures) => (f.satisfaction.average !== null ? `${f.satisfaction.average} / 5` : t('es.dash.none'))
  const tiles: Array<[string, string | number, string?]> = [
    [t('es.dash.total'), s.totals.total], [t('es.dash.open'), s.totals.open], [t('es.dash.overdue'), s.totals.overdue, s.totals.overdue ? 'es-bad' : undefined],
    [t('es.dash.completed'), s.totals.completed], [t('es.dash.on_time'), onTime(s.totals)],
    [t('es.dash.avg_days'), s.totals.avgDaysToComplete ?? t('es.dash.none')], [t('es.dash.satisfaction'), sat(s.totals)],
  ]
  return (
    <div>
      <p className="es-dim">{t('es.dash.help')} <HelpTip text={t('es.dash.help')} /></p>
      <div className="es-stats">
        {tiles.map(([l, v, c]) => <div key={l} className={`es-stat ${c || ''}`}><strong>{v}</strong><span>{l}</span></div>)}
      </div>
      <div className="es-card es-table-wrap">
        <h3>{t('es.dash.by_service')}</h3>
        <table className="es-table">
          <thead><tr><th>{t('es.col.service')}</th><th>{t('es.dash.total')}</th><th>{t('es.dash.open')}</th><th>{t('es.dash.overdue')}</th><th>{t('es.dash.completed')}</th><th>{t('es.dash.on_time')}</th><th>{t('es.dash.avg_days')}</th><th>{t('es.dash.satisfaction')}</th></tr></thead>
          <tbody>
            {s.byService.map(b => (
              <tr key={b.serviceId}>
                <td><strong>{b.code}</strong> {nm(b, isAR)}</td><td>{b.total}</td><td>{b.open}</td><td className={b.overdue ? 'es-bad-text' : ''}>{b.overdue}</td>
                <td>{b.completed}</td><td>{onTime(b)}</td><td>{b.avgDaysToComplete ?? t('es.dash.none')}</td><td>{sat(b)}{b.satisfaction.responses ? <div className="es-dim">{fill(t('es.dash.responses'), { n: b.satisfaction.responses })}</div> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
