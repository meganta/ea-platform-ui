import { monthRange, monthly, yearMonths, countBy, pct, avgDays, onTime, latest, peak, monthLabel, compact, monthOf } from '../reportsModel'

describe('reportsModel', () => {
  it('builds consecutive months, keeping the latest when capped', () => {
    expect(monthRange(['2025-11', null, '2026-02'])).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(monthRange(['2024-01', '2026-01'], 3)).toEqual(['2025-11', '2025-12', '2026-01'])
    expect(monthRange([])).toEqual([])
    expect(monthOf('2025-07-03T00:00:00Z')).toBe('2025-07')
    expect(monthOf('bad')).toBeNull()
  })
  it('counts or sums rows per month by key, keeping empty months', () => {
    const rows = [{ d: '2025-01-05', k: 'A', v: 10 }, { d: '2025-03-01', k: 'B', v: 5 }, { d: '2025-03-09', k: 'A', v: 1 }]
    const b = monthly(rows, r => r.d, r => r.k)
    expect(b.map(x => [x.month, x.total])).toEqual([['2025-01', 1], ['2025-02', 0], ['2025-03', 2]])
    expect(monthly(rows, r => r.d, r => r.k, { weight: r => r.v })[2].parts).toEqual({ B: 5, A: 1 })
    const y = monthly(rows, r => r.d, r => r.k, { months: yearMonths('2025') })
    expect(y).toHaveLength(12)
    expect(peak(y)?.month).toBe('2025-03')
    expect(peak(monthly([], () => null, () => ''))).toBeNull()
  })
  it('groups, rates and averages', () => {
    expect(countBy([{ k: 'x' }, { k: 'y' }, { k: 'x' }, { k: null }], r => r.k)).toEqual([{ key: 'x', n: 2, value: 0 }, { key: 'y', n: 1, value: 0 }])
    expect(countBy([{ k: 'x', v: 1 }, { k: 'y', v: 9 }], r => r.k, r => r.v)[0].key).toBe('y')
    expect(pct(1, 3)).toBe(33)
    expect(pct(1, 0)).toBeNull()
    expect(avgDays([{ a: '2025-01-01', b: '2025-01-04' }, { a: '2025-01-01', b: null }], r => r.a, r => r.b)).toBe(3)
    expect(avgDays([], (r: any) => r, (r: any) => r)).toBeNull()
  })
  it('counts on-time completions over those with a due date (the due day counts)', () => {
    const rows = [
      { done: '2025-01-10T15:00:00Z', due: '2025-01-10T00:00:00Z' },
      { done: '2025-01-12T00:00:00Z', due: '2025-01-10T00:00:00Z' },
      { done: '2025-01-01T00:00:00Z', due: null },
    ]
    expect(onTime(rows, r => r.done, r => r.due)).toEqual({ n: 1, of: 2, pct: 50 })
  })
  it('lists the latest, and formats months and amounts with Latin digits', () => {
    expect(latest([{ d: '2025-01-01' }, { d: null }, { d: '2026-01-01' }], r => r.d, 1)).toEqual([{ d: '2026-01-01' }])
    expect(monthLabel('2025-07', false)).toBe('Jul 25')
    expect(monthLabel('2025-07', true, false)).toBe('يوليو')
    expect(compact(30148000)).toBe('30.1M')
    expect(compact(2500)).toBe('2.5K')
    expect(compact(null)).toBe('—')
  })
})
