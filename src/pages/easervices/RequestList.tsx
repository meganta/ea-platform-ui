import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { EaService, RequestRow, easvcApi, nm, personName } from './easvcApi'
import { categoryClass, day } from './shared'

/** My requests (scope mine) or the EA team's work queue (scope all, with filters). */
export default function RequestList({ scope, services, onOpen }: { scope: 'mine' | 'all'; services: EaService[]; onOpen: (id: string) => void }) {
  const { t, isAR } = useLang()
  const [rows, setRows] = useState<RequestRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState(scope === 'all' ? 'OPEN' : '')
  const [serviceId, setServiceId] = useState('')
  const [assignee, setAssignee] = useState('')
  const [overdue, setOverdue] = useState(false)

  const load = useCallback(() => {
    easvcApi.requests({ scope, search, status, serviceId, assignee, overdue: overdue ? 'true' : undefined })
      .then(r => { setRows(r.requests); setError(null) }).catch(e => setError(e.message))
  }, [scope, search, status, serviceId, assignee, overdue])
  useEffect(() => { const h = setTimeout(load, 250); return () => clearTimeout(h) }, [load])

  const id = (k: string) => `es-${scope}-${k}`
  return (
    <div>
      <div className="es-filters">
        <label className="sr-only" htmlFor={id('search')}>{t('es.search')}</label>
        <input id={id('search')} className="form-input" placeholder={t('es.search')} value={search} onChange={e => setSearch(e.target.value)} />
        <label className="sr-only" htmlFor={id('status')}>{t('es.filter.status')}</label>
        <select id={id('status')} className="form-input" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">{t('es.filter.all')}</option>
          <option value="OPEN">{t('es.filter.open')}</option>
          <option value="DONE">{t('es.filter.done')}</option>
          <option value="CLOSED">{t('es.filter.closed')}</option>
        </select>
        <label className="sr-only" htmlFor={id('service')}>{t('es.filter.service')}</label>
        <select id={id('service')} className="form-input" value={serviceId} onChange={e => setServiceId(e.target.value)}>
          <option value="">{t('es.filter.service')}: {t('es.filter.all')}</option>
          {services.map(s => <option key={s.id} value={s.id}>{s.code} · {nm(s, isAR)}</option>)}
        </select>
        {scope === 'all' && (
          <>
            <label className="sr-only" htmlFor={id('assignee')}>{t('es.col.assignee')}</label>
            <select id={id('assignee')} className="form-input" value={assignee} onChange={e => setAssignee(e.target.value)}>
              <option value="">{t('es.col.assignee')}: {t('es.filter.all')}</option>
              <option value="me">{t('es.filter.mine_assigned')}</option>
              <option value="none">{t('es.filter.unassigned')}</option>
            </select>
            <label className="es-check"><input id={id('overdue')} type="checkbox" checked={overdue} onChange={e => setOverdue(e.target.checked)} /> {t('es.filter.overdue')}</label>
          </>
        )}
      </div>
      {error && <div role="alert" className="es-error">{t('es.load_failed')}: {error}</div>}
      {!rows && !error && <p>{t('es.loading')}</p>}
      {rows && !rows.length && <p className="es-dim">{scope === 'mine' ? t('es.empty_requests') : t('es.empty_queue')}</p>}
      {rows && rows.length > 0 && (
        <div className="es-card es-table-wrap">
          <table className="es-table">
            <thead>
              <tr>
                <th>{t('es.col.number')}</th><th>{t('es.col.title')}</th><th>{t('es.col.status')}</th>
                {scope === 'all' && <th>{t('es.col.requester')}</th>}
                {scope === 'all' && <th>{t('es.col.assignee')}</th>}
                <th>{t('es.col.due')}</th><th>{t('es.col.opened')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="es-clickable" tabIndex={0} onClick={() => onOpen(r.id)} onKeyDown={e => { if (e.key === 'Enter') onOpen(r.id) }} data-testid={`request-${r.number}`}>
                  <td dir="ltr">{r.number}</td>
                  <td><strong>{r.title}</strong><div className="es-dim">{r.service ? `${r.service.code} · ${nm(r.service, isAR)}` : ''}</div></td>
                  <td><span className={`es-badge ${categoryClass(r.statusCategory)}`}>{isAR ? r.statusNameAr : r.statusNameEn}</span></td>
                  {scope === 'all' && <td>{personName(r.requester, isAR)}{r.onBehalfOf?.organization ? <div className="es-dim">{r.onBehalfOf.organization}</div> : null}</td>}
                  {scope === 'all' && <td>{r.assignee ? personName(r.assignee, isAR) : <span className="es-dim">{t('es.detail.unassigned')}</span>}</td>}
                  <td dir="ltr">{day(r.dueAt)}{r.overdue && <span className="es-badge es-bad es-ms">{t('es.overdue')}</span>}</td>
                  <td dir="ltr">{day(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
