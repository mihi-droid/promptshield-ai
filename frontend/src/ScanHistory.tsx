import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const levels = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'] as const
type Level = typeof levels[number]
type Row = { scan_id: string; risk_level: Level; risk_score: number; created_at: string }
const fields = 'scan_id,risk_level,risk_score,created_at'
const pageSize = 20
const label = (level: Level) => level[0] + level.slice(1).toLowerCase()

function localDay(value: string, nextDay = false) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day + Number(nextDay)).toISOString()
}

export function ScanHistory({ userId, revision }: { userId: string; revision: number }) {
  const [search, setSearch] = useState('')
  const [risk, setRisk] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(0)
  const [reload, setReload] = useState(0)
  const [history, setHistory] = useState<{ rows: Row[]; count: number } | null>(null)
  const [overview, setOverview] = useState<{ counts: number[]; recent: Row[] } | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [overviewError, setOverviewError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [confirmId, setConfirmId] = useState('')
  const [deleting, setDeleting] = useState(false)
  const invalidDates = Boolean(from && to && from > to)

  useEffect(() => {
    const client = supabase
    if (!client) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
    setOverviewError('')
    void Promise.all([
      Promise.all(levels.map(level => client.from('scan_history')
        .select('scan_id', { count: 'exact', head: true })
        .eq('user_id', userId).eq('risk_level', level).abortSignal(signal))),
      client.from('scan_history').select(fields).eq('user_id', userId)
        .order('created_at', { ascending: false }).order('scan_id').limit(5).abortSignal(signal),
    ]).then(([counts, recent]) => {
      if (controller.signal.aborted) return
      if (recent.error || counts.some(item => item.error || item.count === null)) {
        setOverview(null)
        setOverviewError('Could not load the dashboard.')
      } else {
        setOverview({ counts: counts.map(item => item.count ?? 0), recent: recent.data as Row[] })
      }
    })
    return () => controller.abort()
  }, [userId, revision, reload])

  useEffect(() => {
    if (!supabase || invalidDates) return
    const controller = new AbortController()
    setHistory(null)
    setHistoryError('')
    let query = supabase.from('scan_history').select(fields, { count: 'exact' }).eq('user_id', userId)
    if (risk) query = query.eq('risk_level', risk)
    if (from) query = query.gte('created_at', localDay(from))
    if (to) query = query.lt('created_at', localDay(to, true))
    const term = search.trim().toLowerCase()
    if (term) {
      if (/^\d{1,3}$/.test(term) && Number(term) <= 100) query = query.eq('risk_score', Number(term))
      else if (/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(term)) query = query.eq('scan_id', term)
      else {
        const matches = levels.filter(level => level.toLowerCase().includes(term))
        if (!matches.length) {
          setHistory({ rows: [], count: 0 })
          return
        }
        query = query.in('risk_level', matches)
      }
    }
    if (sort === 'highest' || sort === 'lowest') {
      query = query.order('risk_score', { ascending: sort === 'lowest' })
    }
    void query.order('created_at', { ascending: sort === 'oldest' }).order('scan_id')
      .range(page * pageSize, (page + 1) * pageSize - 1)
      .abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
      .then(({ data, count, error }) => {
        if (controller.signal.aborted) return
        if (error || count === null) setHistoryError('Could not load saved scans.')
        else if (page > 0 && page * pageSize >= count) setPage(Math.max(0, Math.ceil(count / pageSize) - 1))
        else setHistory({ rows: data as Row[], count })
      })
    return () => controller.abort()
  }, [userId, revision, reload, search, risk, from, to, sort, page, invalidDates])

  async function remove(scanId: string) {
    if (!supabase || deleting) return
    setDeleting(true)
    setDeleteError('')
    const { error } = await supabase.from('scan_history').delete().eq('user_id', userId)
      .eq('scan_id', scanId).abortSignal(AbortSignal.timeout(10000))
    setDeleting(false)
    if (error) setDeleteError('Could not delete this saved scan. Try again.')
    else {
      setConfirmId('')
      setReload(value => value + 1)
    }
  }

  function updateFilter(setter: (value: string) => void, value: string) {
    setter(value)
    setPage(0)
    setConfirmId('')
  }

  const total = overview?.counts.reduce((sum, count) => sum + count, 0) ?? 0
  return <>
    <section className="scan-dashboard" aria-labelledby="dashboard-heading">
      <h3 id="dashboard-heading">Security dashboard</h3>
      {overviewError ? <p role="alert">{overviewError} <button onClick={() => setReload(n => n + 1)}>Retry</button></p>
        : !overview ? <p role="status">Loading dashboard…</p> : <div className="dashboard-grid">
          <div className="card">
            <p>Total saved scans</p><strong className="dashboard-total">{total}</strong>
            <h4>Risk distribution</h4>
            <ul className="risk-bars">{levels.map((level, index) => <li key={level}>
              <span>{label(level)}</span><progress aria-label={label(level)} value={overview.counts[index]} max={total || 1} />
              <strong>{overview.counts[index]}</strong>
            </li>)}</ul>
          </div>
          <div className="card">
            <h4>Recent saved scans</h4>
            {overview.recent.length === 0 ? <p>No saved scans yet.</p> : <ul className="history-list">
              {overview.recent.map(row => <li key={row.scan_id}>
                <strong>{label(row.risk_level)} · {row.risk_score}/100</strong>
                <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time>
              </li>)}
            </ul>}
          </div>
        </div>}
    </section>
    <section className="card saved-scans" aria-labelledby="history-heading">
      <h3 id="history-heading">Saved scans</h3>
      <div className="history-controls">
        <label>Search saved scans<input type="search" value={search} placeholder="Risk, score, or full scan ID"
          onChange={e => updateFilter(setSearch, e.target.value)} /></label>
        <label>Risk level<select value={risk} onChange={e => updateFilter(setRisk, e.target.value)}>
          <option value="">All levels</option>{levels.map(level => <option key={level} value={level}>{label(level)}</option>)}
        </select></label>
        <label>From date<input type="date" value={from} onChange={e => updateFilter(setFrom, e.target.value)} /></label>
        <label>To date<input type="date" value={to} onChange={e => updateFilter(setTo, e.target.value)} /></label>
        <label>Sort by<select value={sort} onChange={e => updateFilter(setSort, e.target.value)}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
          <option value="highest">Highest score</option><option value="lowest">Lowest score</option>
        </select></label>
      </div>
      {invalidDates ? <p role="alert">The end date must be on or after the start date.</p>
        : historyError ? <p role="alert">{historyError} <button onClick={() => setReload(n => n + 1)}>Retry</button></p>
        : !history ? <p role="status">Loading saved scans…</p>
        : history.count === 0 ? <p>No saved scans match these filters.</p> : <>
          <p>{history.count} matching saved scans</p>
          <ul className="history-list">{history.rows.map(row => <li key={row.scan_id}>
            <div><strong>{label(row.risk_level)} · {row.risk_score}/100</strong>
              <p><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time></p>
              <small className="scan-reference">{row.scan_id}</small>
            </div>
            {confirmId === row.scan_id ? <div className="scan-actions">
              <button className="button secondary" disabled={deleting} onClick={() => void remove(row.scan_id)}>Confirm delete</button>
              <button className="button secondary" disabled={deleting} onClick={() => setConfirmId('')}>Cancel</button>
            </div> : <button className="button secondary" disabled={deleting} onClick={() => { setDeleteError(''); setConfirmId(row.scan_id) }}>Delete</button>}
          </li>)}</ul>
          {history.count > pageSize && <div className="scan-actions">
            <button className="button secondary" disabled={page === 0} onClick={() => { setConfirmId(''); setPage(page - 1) }}>Previous</button>
            <button className="button secondary" disabled={(page + 1) * pageSize >= history.count} onClick={() => { setConfirmId(''); setPage(page + 1) }}>Next</button>
            <span>Page {page + 1} of {Math.ceil(history.count / pageSize)}</span>
          </div>}
        </>}
      {deleteError && <p role="alert">{deleteError}</p>}
    </section>
  </>
}
