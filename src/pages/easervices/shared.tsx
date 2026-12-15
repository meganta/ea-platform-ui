import { ApiError, StatusCategory } from './easvcApi'

export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ''))
export const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '—')

export function categoryClass(c: StatusCategory | string) {
  return c === 'DONE' ? 'es-good' : c === 'CLOSED' ? 'es-bad' : c === 'REVIEW' ? 'es-warn' : c === 'OPEN' ? 'es-info' : 'es-neutral'
}

/** An API error with the server's list of problems (workflow checks, missing inputs). */
export function ErrorBox({ error, t }: { error: unknown; t: (k: string) => string }) {
  if (!error) return null
  const e = error as ApiError
  return (
    <div role="alert" className="es-error">
      <div>{e.message || String(error)}</div>
      {e.problems?.length ? (
        <>
          <div>{t('es.problems')}</div>
          <ul className="es-list">{e.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </>
      ) : null}
    </div>
  )
}

export const MAX_FILE = 25 * 1024 * 1024
