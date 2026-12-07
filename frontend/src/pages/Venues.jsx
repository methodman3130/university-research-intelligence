import { useState } from "react"
import client, { errorMessage } from "../api/client"
import {
  Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Skeleton,
} from "../components/ui"

const MODES = [
  ["recommend", "Find a venue", "Paste a title, abstract or keywords"],
  ["search", "Look up a journal", "Search by journal name, e.g. JABES"],
]

/** Article processing charge, rendered as three distinct states.
 *
 *  `free_to_publish` is deliberately true / false / null. Null means the
 *  charge was never disclosed, and showing that as green "free" is how a
 *  research office ends up with an unexpected invoice -- so unknown gets
 *  its own neutral treatment, never the positive one.
 */
function ChargeBadge({ venue }) {
  if (venue.free_to_publish === true) {
    return <Badge tone="positive">No publication charge</Badge>
  }
  if (typeof venue.apc_usd === "number" && venue.apc_usd > 0) {
    return <Badge tone="caution">APC ${venue.apc_usd.toLocaleString()}</Badge>
  }
  return (
    <Badge tone="neutral" title="No charge recorded by OpenAlex or DOAJ. Confirm with the journal before submitting.">
      Charge not disclosed
    </Badge>
  )
}

function VenueCard({ venue }) {
  const topics = (venue.topics || []).filter(t => t.name).slice(0, 4)
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold leading-snug text-slate-900">
            {venue.homepage ? (
              <a href={venue.homepage} target="_blank" rel="noreferrer"
                 className="hover:text-uc-800 hover:underline">
                {venue.name}
              </a>
            ) : venue.name}
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            {venue.publisher || "Publisher not recorded"}
            {venue.issn_l && <span className="text-slate-400"> · ISSN {venue.issn_l}</span>}
          </p>
        </div>
        {typeof venue.topical_works === "number" && venue.topical_works > 0 && (
          <div className="shrink-0 text-right">
            <p className="text-lg font-black tabular-nums text-uc-800">{venue.topical_works}</p>
            <p className="text-xs text-slate-500">matching papers</p>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <ChargeBadge venue={venue} />
        {venue.is_oa && <Badge tone="info">Open access</Badge>}
        {venue.in_doaj && <Badge tone="info">In DOAJ</Badge>}
        {typeof venue.h_index === "number" && (
          <Badge tone="brand">h-index {venue.h_index}</Badge>
        )}
        {typeof venue.citedness_2yr === "number" && (
          <Badge tone="neutral" title="OpenAlex 2-year mean citedness">
            2yr citedness {venue.citedness_2yr.toFixed(2)}
          </Badge>
        )}
        {venue.scopus
          ? <Badge tone="positive">Scopus {venue.scopus.quartile || "indexed"}</Badge>
          : <Badge tone="neutral" title="Scopus quartiles require the Scopus Source List, which is not loaded.">
              Scopus status unverified
            </Badge>}
      </div>

      {topics.length > 0 && (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          <span className="font-semibold text-slate-600">Publishes in: </span>
          {topics.map(t => t.name).join(" · ")}
        </p>
      )}
    </Card>
  )
}

export default function Venues() {
  const [mode, setMode] = useState("recommend")
  const [query, setQuery] = useState("")
  const [freeOnly, setFreeOnly] = useState(false)
  const [oaOnly, setOaOnly] = useState(false)
  const [minH, setMinH] = useState("")
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const active = MODES.find(m => m[0] === mode)

  async function run(e) {
    e?.preventDefault()
    if (query.trim().length < (mode === "recommend" ? 3 : 2)) return
    setLoading(true)
    setError("")
    try {
      const params = { q: query.trim(), limit: 25 }
      if (mode === "recommend") {
        if (freeOnly) params.free_only = true
        if (oaOnly) params.open_access_only = true
        if (minH) params.min_h_index = Number(minH)
      }
      const { data } = await client.get(`/api/venues/${mode}`, { params })
      setResult(data)
    } catch (err) {
      setError(errorMessage(err, "Couldn't search venues. Please try again."))
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  const venues = result?.venues || []

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Publication Venues"
        subtitle="Find indexed journals that publish work like yours, with what each one charges to publish. Ranked by how many matching papers a journal has actually published — not by name similarity."
      />

      <div className="mt-6 flex flex-wrap gap-2">
        {MODES.map(([value, label]) => (
          <button
            key={value}
            onClick={() => { setMode(value); setResult(null); setError("") }}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              mode === value
                ? "bg-uc-800 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={run} className="mt-4">
        <textarea
          value={query}
          onChange={e => setQuery(e.target.value)}
          rows={mode === "recommend" ? 3 : 1}
          placeholder={active[2]}
          className="w-full resize-y rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-uc-600 focus:ring-2 focus:ring-uc-100"
        />

        {mode === "recommend" && (
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={freeOnly}
                     onChange={e => setFreeOnly(e.target.checked)}
                     className="h-4 w-4 rounded border-slate-300 text-uc-700" />
              <span className="text-slate-700">Free to publish only</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={oaOnly}
                     onChange={e => setOaOnly(e.target.checked)}
                     className="h-4 w-4 rounded border-slate-300 text-uc-700" />
              <span className="text-slate-700">Open access only</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-700">Min h-index</span>
              <input type="number" min="0" value={minH}
                     onChange={e => setMinH(e.target.value)}
                     className="w-20 rounded-lg border border-slate-300 px-2 py-1" />
            </label>
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          <Button type="submit" disabled={loading || !query.trim()}>
            {loading ? "Searching…" : "Search venues"}
          </Button>
          {result?.matched_works > 0 && (
            <p className="text-sm text-slate-500">
              {result.matched_works.toLocaleString()} matching papers analysed
            </p>
          )}
        </div>
      </form>

      {freeOnly && (
        <p className="mt-3 text-xs text-slate-500">
          Showing only journals confirmed to charge nothing. Journals that never
          disclosed a charge are hidden rather than assumed free.
        </p>
      )}

      <div className="mt-6 space-y-3">
        {loading && <Skeleton rows={4} />}

        {!loading && error && <ErrorNote onRetry={run}>{error}</ErrorNote>}

        {!loading && !error && result && venues.length === 0 && (
          <EmptyState title="No venues matched">
            Try broader keywords, or loosen the filters — requiring both free
            publication and a high h-index narrows the field quickly.
          </EmptyState>
        )}

        {!loading && !error && !result && (
          <EmptyState title="Describe your paper to begin">
            Paste an abstract or a few keywords. The search looks at which
            journals published similar work, then shows what each charges.
          </EmptyState>
        )}

        {!loading && venues.map(v => <VenueCard key={v.openalex_id} venue={v} />)}
      </div>

      {result && !result.scopus_loaded && venues.length > 0 && (
        <p className="mt-6 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
          <span className="font-semibold text-slate-600">On Scopus status: </span>
          metrics here come from OpenAlex and DOAJ, which are open and free to
          query. Scopus quartiles need Elsevier's Source List, which requires a
          Scopus login to download — until it is loaded, indexing is shown as
          unverified rather than guessed.
        </p>
      )}
    </div>
  )
}
