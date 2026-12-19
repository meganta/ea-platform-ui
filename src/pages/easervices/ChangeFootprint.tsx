import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { Footprint, FootprintItem, FootprintStatus, FootprintStepKey, FootprintStepResult, LinkCandidate, LinkKind, easvcApi } from './easvcApi'
import { ErrorBox, fill } from './shared'

/** Which record a step is satisfied by linking (steps not listed are read from the records only). */
export const STEP_LINK: Partial<Record<FootprintStepKey, { kind: LinkKind; role?: 'BASELINE' | 'AFTER' }>> = {
  OBJECTS: { kind: 'REPOSITORY_OBJECT' },
  BASELINE_VIEW: { kind: 'EA_VIEW', role: 'BASELINE' },
  ASSESSMENT: { kind: 'DESIGN_REVIEW' },
  PLAN: { kind: 'WORK_PACKAGE' },
  AFTER_VIEW: { kind: 'EA_VIEW', role: 'AFTER' },
  SAVINGS: { kind: 'FINANCIAL_OPPORTUNITY' },
}

/** Where a linked or read record opens in ArchMind (none for a hidden one). */
export function itemHref(step: FootprintStepKey, item: FootprintItem): string | null {
  if (item.hidden) return null
  switch (step) {
    case 'OBJECTS': case 'REFERENCE': return `/repository?asset=${encodeURIComponent(item.id)}`
    case 'BASELINE_VIEW': case 'AFTER_VIEW': return `/ea-views?viewId=${encodeURIComponent(item.id)}`
    case 'ASSESSMENT': return `/design-reviews?review=${encodeURIComponent(item.id)}`
    case 'HEALTH': return `/architecture-health?domain=${encodeURIComponent(item.name)}`
    case 'PLAN': return '/ea-planning?tab=target'
    case 'ADM_CYCLE': return `/adm-cycles?cycle=${encodeURIComponent(item.id)}`
    case 'SAVINGS': return '/reports/savings'
    default: return null
  }
}
/** Where to go to complete a step that is read from the records. */
const STEP_PLACE: Partial<Record<FootprintStepKey, string>> = { HEALTH: '/architecture-health', REFERENCE: '/reference-architectures', ADM_CYCLE: '/adm-cycles' }

const statusClass = (s: FootprintStatus) => (s === 'DONE' ? 'es-good' : s === 'PARTIAL' ? 'es-warn' : s === 'MISSING' ? 'es-bad' : 'es-neutral')

/**
 * The change footprint of a request: every part of ArchMind the change must reach, read from the
 * records. The EA team links the records, marks a step not applicable with a reason, and sees what
 * is still missing before closing the request.
 */
export default function ChangeFootprint({ requestId }: { requestId: string }) {
  const { t, isAR } = useLang()
  const [fp, setFp] = useState<Footprint | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    easvcApi.footprint(requestId).then(x => { if (!Array.isArray(x?.results)) throw new Error('Unexpected answer'); setFp(x); setError(null) }).catch(setError)
  }, [requestId])
  useEffect(() => { load() }, [load])

  async function act(fn: () => Promise<unknown>) {
    setBusy(true); setError(null)
    try { const r = await fn(); if (r && typeof r === 'object' && 'results' in (r as any)) setFp(r as Footprint); else load() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  if (!fp) return (
    <section className="es-card" aria-busy={!error}>
      <h3>{t('es.fp.title')}</h3>
      {error ? <ErrorBox error={error} t={t} /> : <p className="es-dim">{t('es.loading')}</p>}
    </section>
  )
  return (
    <section className="es-card es-fp" dir={isAR ? 'rtl' : 'ltr'}>
      <div className="es-fp-head">
        <h3>{t('es.fp.title')} <HelpTip text={t('es.fp.help')} /></h3>
        <span className={`es-badge ${fp.finished ? 'es-good' : 'es-warn'}`}>{fill(t('es.fp.progress'), { done: fp.complete, of: fp.applicable })}</span>
      </div>
      <div className="es-fp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={fp.applicable} aria-valuenow={fp.complete} aria-label={t('es.fp.title')}>
        <span style={{ width: `${fp.applicable ? Math.round((fp.complete / fp.applicable) * 100) : 100}%` }} />
      </div>
      <ErrorBox error={error} t={t} />
      <ol className="es-fp-steps">
        {fp.results.map(r => <Step key={r.key} r={r} fp={fp} busy={busy} act={act} requestId={requestId} />)}
      </ol>
    </section>
  )
}

function Step({ r, fp, busy, act, requestId }: { r: FootprintStepResult; fp: Footprint; busy: boolean; act: (fn: () => Promise<unknown>) => Promise<void>; requestId: string }) {
  const { t } = useLang()
  const [picking, setPicking] = useState(false)
  const [marking, setMarking] = useState(false)
  const [reason, setReason] = useState('')
  const link = STEP_LINK[r.key]
  const canLink = fp.canEdit && !!link && fp.see[link.kind] && r.status !== 'NOT_APPLICABLE'
  const place = STEP_PLACE[r.key]
  const counted = r.key === 'HEALTH' || r.key === 'REFERENCE' || (r.key === 'PLAN' && r.total > 1)
  return (
    <li className={`es-fp-step es-fp-${r.status.toLowerCase()}`}>
      <div className="es-fp-line">
        <span className={`es-badge ${statusClass(r.status)}`}>{t(`es.fp.status.${r.status}`)}</span>
        <strong>{t(`es.fp.step.${r.key}`)}</strong>
        {counted && r.status !== 'NOT_APPLICABLE' && r.total > 0 && <span className="es-dim">{fill(t('es.fp.count'), { done: r.done, of: r.total })}</span>}
        <HelpTip text={t(`es.fp.hint.${r.key}`)} />
      </div>
      {r.status === 'NOT_APPLICABLE' && (
        <p className="es-dim">{r.ended ? t('es.fp.ended') : fill(t('es.fp.na_reason'), { reason: r.notApplicable?.reason || '' })}
          {fp.canEdit && !r.ended && <> <button className="es-link" disabled={busy} onClick={() => act(() => easvcApi.markStep(requestId, r.key, false))}>{t('es.fp.applies_again')}</button></>}
        </p>
      )}
      {r.items.length > 0 && r.status !== 'NOT_APPLICABLE' && (
        <ul className="es-fp-items">
          {r.items.map(it => {
            const href = itemHref(r.key, it)
            const name = it.hidden ? t('es.fp.hidden') : it.name || it.id
            return (
              <li key={`${it.id}-${it.linkId || ''}`}>
                {href ? <a href={href}>{name}</a> : <span>{name}</span>}
                {it.status && <span className="es-dim"> · {t(`es.fp.item.${it.status}`) === `es.fp.item.${it.status}` ? it.status : t(`es.fp.item.${it.status}`)}</span>}
                {it.detail && <span className="es-dim"> · <span dir="ltr">{it.detail}</span></span>}
                {fp.canEdit && it.linkId && (
                  <button className="es-link es-fp-remove" disabled={busy} aria-label={fill(t('es.fp.remove'), { name })} title={fill(t('es.fp.remove'), { name })}
                    onClick={() => act(() => easvcApi.removeLink(requestId, it.linkId!))}>×</button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {r.status !== 'NOT_APPLICABLE' && (canLink || place || (fp.canEdit && r.key !== 'CLOSED')) && (
        <div className="es-row es-fp-actions">
          {canLink && <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setPicking(x => !x)}>{t(`es.fp.link.${r.key}`)}</button>}
          {place && <a className="btn btn-secondary btn-sm" href={place}>{t(`es.fp.open.${r.key}`)}</a>}
          {fp.canEdit && r.key !== 'CLOSED' && <button className="es-link" disabled={busy} onClick={() => setMarking(x => !x)}>{t('es.fp.mark_na')}</button>}
        </div>
      )}
      {picking && link && <Picker requestId={requestId} kind={link.kind} onPick={c => act(async () => { await easvcApi.addLink(requestId, { kind: link.kind, refId: c.id, role: link.role }); setPicking(false) })} busy={busy} />}
      {marking && (
        <form className="es-fp-na" onSubmit={e => { e.preventDefault(); act(async () => { const x = await easvcApi.markStep(requestId, r.key, true, reason); setMarking(false); setReason(''); return x }) }}>
          <label className="form-label" htmlFor={`es-fp-na-${r.key}`}>{t('es.fp.na_why')}</label>
          <input id={`es-fp-na-${r.key}`} className="form-input" value={reason} onChange={e => setReason(e.target.value)} required minLength={3} maxLength={1000} />
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || reason.trim().length < 3}>{t('es.fp.mark_na_save')}</button>
        </form>
      )}
    </li>
  )
}

function Picker({ requestId, kind, onPick, busy }: { requestId: string; kind: LinkKind; onPick: (c: LinkCandidate) => void; busy: boolean }) {
  const { t } = useLang()
  const [search, setSearch] = useState('')
  const [list, setList] = useState<LinkCandidate[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => {
    const h = setTimeout(() => { easvcApi.linkCandidates(requestId, kind, search).then(x => { setList(x); setError(null) }).catch(setError) }, 250)
    return () => clearTimeout(h)
  }, [requestId, kind, search])
  const id = `es-fp-search-${kind}`
  return (
    <div className="es-fp-picker">
      <label className="form-label" htmlFor={id}>{t(`es.fp.search.${kind}`)}</label>
      <input id={id} className="form-input" value={search} onChange={e => setSearch(e.target.value)} autoFocus />
      <ErrorBox error={error} t={t} />
      {list && !list.length && <p className="es-dim">{t('es.fp.no_match')}</p>}
      {!!list?.length && (
        <ul className="es-fp-items">
          {list.map(c => (
            <li key={c.id}>
              <button className="es-link" disabled={busy} onClick={() => onPick(c)}>{c.name}</button>
              {(c.detail || c.status) && <span className="es-dim"> · <span dir="ltr">{[c.detail, c.status].filter(Boolean).join(' · ')}</span></span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
