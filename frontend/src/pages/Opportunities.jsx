import { useEffect, useMemo, useState } from "react"
import api, { errorMessage } from "../api/client"
import { Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Skeleton } from "../components/ui"

const TABS = [
  ["ALL", "All"],
  ["CALL_FOR_PAPER_NATIONAL", "National Call for Papers"],
  ["CALL_FOR_PAPER_INTERNATIONAL", "International Call for Papers"],
  ["GRANT_PHILIPPINES", "Philippine Grants"],
  ["GRANT_INTERNATIONAL", "International Grants"],
]

export default function Opportunities() {
  const [items, setItems] = useState([])
  const [query, setQuery] = useState("")
  const [tab, setTab] = useState("ALL")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  // This request previously had no .catch(). Any failure â an expired
  // token, or the backend waking from sleep â became an unhandled
  // promise rejection and the page just sat there empty with no
  // explanation. A 401 is left to the axios interceptor, which signs the
  // user out and lets ProtectedRoute send them to /login.
  useEffect(() => {
    let cancelled = false

    api
      .get("/api/opportunities")
      .then((res) => {
        if (cancelled) return
        setItems(Array.isArray(res.data) ? res.data : [])
      })
      .catch((err) => {
        if (cancelled || err?.response?.status === 401) return
        setError(errorMessage(err, "Couldn't load opportunities."))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  function reload() {
    setLoading(true)
    setError("")
    api
      .get("/api/opportunities")
      .then((res) => setItems(Array.isArray(res.data) ? res.data : []))
      .catch((err) => setError(errorMessage(err, "Couldn't load opportunities.")))
      .finally(() => setLoading(false))
  }

  function category(item) {
    return item.category || item.opportunity_type || ""
  }

  const counts = useMemo(() => {
    const result = {
      ALL: items.length,
      CALL_FOR_PAPER_NATIONAL: 0,
      CALL_FOR_PAPER_INTERNATIONAL: 0,
      GRANT_PHILIPPINES: 0,
      GRANT_INTERNATIONAL: 0,
    }

    items.forEach((item) => {
      const c = category(item)
      if (result[c] !== undefined) {
        result[c]++
      }
    })

    return result
  }, [items])

  const filtered = useMemo(() => {
    const q = query.toLowerCase()

    return items
      .filter((item) => {
        if (tab === "ALL") return true
        return category(item) === tab
      })
      .filter((item) => {
        return `${item.title} ${item.organization} ${item.summary} ${category(item)}`
          .toLowerCase()
          .includes(q)
      })
  }, [items, tab, query])

  // Printing captures whatever is currently filtered/searched rather than
  // always every opportunity, so the hard copy matches what the person
  // was actually looking at (e.g. just "Philippine Grants").
  const activeTabLabel = TABS.find(([value]) => value === tab)?.[1] ?? "All"

  const printedAt = new Date().toLocaleString("en-PH", {
    dateStyle: "long",
    timeStyle: "short",
  })

  return (
    <div>
      <PageHeader
        title="Call for Papers & Grants"
        subtitle="Research opportunities collected from official sources."
      >
        {/* Prints exactly what's currently filtered/searched below --
            hidden on the printed page itself via print:hidden. */}
        <Button
          type="button"
          variant="secondary"
          onClick={() => window.print()}
          className="print:hidden"
          title="Print a hard copy of the opportunities currently shown below"
        >
          Print
        </Button>
      </PageHeader>

      {/* Only rendered on paper -- gives the hard copy a header saying
          what it is, which filter produced it, and when it was printed,
          none of which is obvious once it's out of the browser. */}
      <div className="hidden print:block print:mb-6">
        <p className="text-base font-bold">Call for Papers & Grants</p>
        <p className="text-sm font-semibold text-slate-700">
          {activeTabLabel} &middot; {filtered.length} opportunit{filtered.length === 1 ? "y" : "ies"}
        </p>
        <p className="text-xs text-slate-500">Printed {printedAt}</p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2 print:hidden">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === value
                ? "bg-uc-800 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {label}
            <span className="ml-2">{counts[value]}</span>
          </button>
        ))}
      </div>

      <input
        className="mt-5 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100 print:hidden"
        placeholder="Search calls and grantsâ¦"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="mt-6 print:hidden">
        {loading && <Skeleton rows={4} />}

        {!loading && error && <ErrorNote onRetry={reload}>{error}</ErrorNote>}

        {!loading && !error && filtered.length === 0 && (
          <EmptyState title="No opportunities match this filter yet">
            Try a different tab, or clear the search box.
          </EmptyState>
        )}
      </div>

      <div className="mt-6 grid gap-5 print:mt-0 print:gap-4">
        {!loading && !error && filtered.map((item) => (
          <Card
            key={item.id}
            className="p-6 print:break-inside-avoid print:rounded-none print:border-slate-300 print:p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{category(item)}</Badge>
              <span className="text-xs font-bold uppercase text-slate-500">{item.organization}</span>
              {item.status && <Badge tone="positive">{item.status}</Badge>}
            </div>

            <h2 className="mt-3 text-xl font-bold text-slate-900">{item.title}</h2>

            <p className="mt-3 text-slate-600">
              {item.summary?.substring(0, 500)}
            </p>

            {item.indexing_database && (
              <p className="mt-3 text-sm font-semibold text-uc-800">
                Indexing: {item.indexing_database}
              </p>
            )}

            {item.deadline && (
              <p className="mt-3 text-sm text-slate-700">Deadline: {item.deadline}</p>
            )}

            <a
              href={item.source_url}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-block font-semibold text-uc-800 hover:underline print:hidden"
            >
              Open official source â
            </a>

            {/* A clickable link does nothing on paper, so the printed
                copy shows the actual URL as text instead. */}
            {item.source_url && (
              <p className="mt-4 hidden text-sm break-all text-slate-600 print:block">
                Source: {item.source_url}
              </p>
            )}
          </Card>
        ))}
      </div>
    </div>
  )
}
