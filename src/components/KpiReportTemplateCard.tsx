import { useEffect, useRef, useState } from 'react'
import HelpTip from './HelpTip'
import { KpiReportTemplate, alignmentApi } from '../lib/strategy-alignment'

type T = (key: string) => string
const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), text)
/** Periods a PowerPoint report can be built for (the template is quarterly / half-yearly / annual). */
export const DECK_PERIODS = ['Q1', 'Q2', 'Q3', 'Q4', 'H1', 'H2', 'Y']

/**
 * The organization's own KPI report template (PowerPoint with placeholders): what the server read from it,
 * upload / replace, download and remove. Generated reports follow it exactly.
 */
export default function KpiReportTemplateCard({ t, canEdit, onChange }: { t: T; canEdit: boolean; onChange: (template: KpiReportTemplate | null) => void }) {
  const [template, setTemplate] = useState<KpiReportTemplate | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const set = (next: KpiReportTemplate | null) => { setTemplate(next); onChange(next) }
  useEffect(() => {
    alignmentApi.reportTemplate().then(r => set(r.template)).catch((e: any) => setError(e.message)).finally(() => setLoaded(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn() } catch (e: any) { setError(e.message) } finally { setBusy(false) } }
  const onFile = (file?: File | null) => { if (file) act(async () => set((await alignmentApi.uploadReportTemplate(file)).template)) }

  return <div className="kpi-template" data-testid="kpi-template">
    <h4>{t('strategy.kpi.tpl.title')}<HelpTip text={t('strategy.kpi.tpl.help')} /></h4>
    {error && <p className="kpi-template-error" role="alert">{error}</p>}
    {loaded && !template && <p className="impact-note">{t('strategy.kpi.tpl.none')}</p>}
    {template && <p className="impact-note">{fill(t('strategy.kpi.tpl.current'), { file: template.fileName, date: (template.uploadedAt || '').slice(0, 10), cards: template.check?.summarySlots ?? 0 })}</p>}
    <div className="panel-actions">
      {canEdit && <>
        <label className="kpi-sr-only" htmlFor="kpi-template-file">{t('strategy.kpi.tpl.file')}</label>
        <input ref={input} id="kpi-template-file" type="file" accept=".pptx,.potx" hidden disabled={busy} onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        <button disabled={busy} onClick={() => input.current?.click()}>{t(template ? 'strategy.kpi.tpl.replace' : 'strategy.kpi.tpl.upload')}</button>
      </>}
      {template && <button disabled={busy} onClick={() => act(() => alignmentApi.downloadReportTemplate(template.fileName))}>{t('strategy.kpi.tpl.download')}</button>}
      {template && canEdit && <button disabled={busy} onClick={() => { if (window.confirm(t('strategy.kpi.tpl.remove_confirm'))) act(async () => { await alignmentApi.removeReportTemplate(); set(null) }) }}>{t('strategy.kpi.tpl.remove')}</button>}
    </div>
  </div>
}
