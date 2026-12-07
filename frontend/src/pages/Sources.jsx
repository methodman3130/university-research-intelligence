import { useEffect, useState } from "react"
import api, { errorMessage } from "../api/client"
import { Badge, Card, EmptyState, ErrorNote, PageHeader, Skeleton } from "../components/ui"

export default function Sources() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  function load() {
    setLoading(true)
    setError("")
    api
      .get("/api/sources")
      .then(r => setItems(Array.isArray(r.data) ? r.data : []))
      .catch(err => setError(errorMessage(err, "Couldn't load sources.")))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  return (
    <div>
      <PageHeader
        title="Opportunity Sources"
        subtitle="Official sites the pipeline watches for grants and calls for papers."
      />

      <div className="mt-6">
        {loading && <Skeleton rows={4} />}

        {!loading && error && <ErrorNote onRetry={load}>{error}</ErrorNote>}

        {!loading && !error && items.length === 0 && (
          <EmptyState title="No sources configured yet" />
        )}

        {!loading && !error && items.length > 0 && (
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Code</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Source</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Trust</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Enabled</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold text-slate-900">{item.code}</td>
                    <td className="px-4 py-3 text-slate-700">{item.name}</td>
                    <td className="px-4 py-3 text-slate-700">{item.trust_level}</td>
                    <td className="px-4 py-3">
                      <Badge tone={item.enabled ? "positive" : "neutral"}>
                        {item.enabled ? "Yes" : "No"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  )
}
