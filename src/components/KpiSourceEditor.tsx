import { useEffect, useState } from 'react'
import { useLang } from '../contexts/LangContext'
import HelpTip from './HelpTip'
import { KpiSource, KpiSourceBasis, KpiSourceCatalogue, TrackedKpi, alignmentApi } from '../lib/strategy-alignment'

type T = (key: string) => string

/** The catalogue is read once per page (it only changes with new services). */
let cached: Promise<KpiSourceCatalogue> | null = null
const catalogue = () => (cached ||= alignmentApi.sources().catch(e => { cached = null; throw e }))
/** Test hook: forget the cached catalogue. */
export const resetSourceCatalogue = () => { cached = null }

/**
 * Where a KPI's measure comes from: entered by hand, or calculated from ArchMind records (EA Services
 * requests, compliance reviews, achieved savings) for the period or year to date. Reviewers choose it.
 */
export default function KpiSourceEditor({ t, kpi, canEdit, busy, onSave }: { t: T; kpi: TrackedKpi; canEdit: boolean; busy: boolean; onSave: (source: KpiSource | null) => void }) {
  const { isAR } = useLang()
  const [open, setOpen] = useState(false)
  const [cat, setCat] = useState<KpiSourceCatalogue | null>(null)
  const [error, setError] = useState('')
  const [code, setCode] = useState(kpi.source?.code || '')
  const [scope, setScope] = useState(kpi.source?.scope || '')
  const [basis, setBasis] = useState<KpiSourceBasis>(kpi.source?.basis || 'PERIOD')
  useEffect(() => { if (open || kpi.source) catalogue().then(setCat).catch((e: any) => setError(e.message)) }, [open, kpi.source])
  const def = cat?.sources.find(d => d.code === (open ? code : kpi.source?.code))
  const name = (d?: { nameAr: string; nameEn: string }) => (d ? (isAR ? d.nameAr : d.nameEn) : '')
  const scopeName = (s?: string | null) => {
    if (!s) return ''
    const svc = cat?.services.find(x => x.code === s)
    return svc ? `${svc.code} · ${name(svc)}` : t(`strategy.kpi.src.review_type.${s}`)
  }
  const id = `kpi-src-${kpi.id}`
  return (
    <div className="kpi-source">
      {kpi.source
        ? <small className="kpi-source-line">{t('strategy.kpi.src.from')}: {name(def) || kpi.source.code}{kpi.source.scope ? ` (${scopeName(kpi.source.scope)})` : ''} · {t(`strategy.kpi.src.basis.${kpi.source.basis}`)}</small>
        : canEdit && <small className="kpi-source-line">{t('strategy.kpi.src.by_hand')}</small>}
      {canEdit && <button className="link-button" aria-expanded={open} onClick={() => setOpen(x => !x)}>{t(kpi.source ? 'strategy.kpi.src.change' : 'strategy.kpi.src.set')}</button>}
      {error && <small role="alert" className="error">{error}</small>}
      {open && cat && (
        <form className="kpi-source-form" onSubmit={e => { e.preventDefault(); onSave(code ? { code, scope: def?.scope ? scope || null : null, basis } : null); setOpen(false) }}>
          <label htmlFor={`${id}-code`}>{t('strategy.kpi.src.source')}<HelpTip text={t('strategy.kpi.src.help')} />
            <select id={`${id}-code`} value={code} onChange={e => { setCode(e.target.value); setScope('') }}>
              <option value="">{t('strategy.kpi.src.by_hand')}</option>
              {cat.sources.map(d => <option key={d.code} value={d.code}>{name(d)}</option>)}
            </select>
          </label>
          {def?.scope === 'SERVICE' && (
            <label htmlFor={`${id}-scope`}>{t('strategy.kpi.src.service')}
              <select id={`${id}-scope`} value={scope} onChange={e => setScope(e.target.value)}>
                <option value="">{t('strategy.kpi.src.all_services')}</option>
                {cat.services.map(s => <option key={s.code} value={s.code}>{s.code} · {name(s)}</option>)}
              </select>
            </label>
          )}
          {def?.scope === 'REVIEW_TYPE' && (
            <label htmlFor={`${id}-scope`}>{t('strategy.kpi.src.review')}
              <select id={`${id}-scope`} value={scope} onChange={e => setScope(e.target.value)}>
                <option value="">{t('strategy.kpi.src.all_reviews')}</option>
                {cat.reviewTypes.map(r => <option key={r} value={r}>{t(`strategy.kpi.src.review_type.${r}`)}</option>)}
              </select>
            </label>
          )}
          {code && (
            <label htmlFor={`${id}-basis`}>{t('strategy.kpi.src.basis')}
              <select id={`${id}-basis`} value={basis} onChange={e => setBasis(e.target.value as KpiSourceBasis)}>
                {cat.bases.map(b => <option key={b} value={b}>{t(`strategy.kpi.src.basis.${b}`)}</option>)}
              </select>
            </label>
          )}
          <div className="kpi-source-actions">
            <button type="submit" disabled={busy}>{t('strategy.kpi.src.save')}</button>
            <button type="button" onClick={() => setOpen(false)}>{t('strategy.kpi.src.cancel')}</button>
          </div>
        </form>
      )}
    </div>
  )
}
