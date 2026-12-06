import { AddDocument } from './AddDocument'
import { StatusBadge } from './StatusBadge'
import { useDocuments } from './useDocuments'

export function LibraryPage() {
  const { documents, loading, slow, error, refresh } = useDocuments()

  return (
    <div className="page">
      <AddDocument onAdded={() => void refresh()} />

      <section className="card" aria-labelledby="library-title">
        <h2 id="library-title">Library</h2>
        {loading && (
          <p className="muted" role="status">
            {slow
              ? 'Waking up the server… Free hosting sleeps when nobody uses it; this takes up to a minute.'
              : 'Loading…'}
          </p>
        )}
        {error && (
          <p role="alert" className="message error">
            {error}. {import.meta.env.VITE_API_BASE ? 'The server may be restarting, try again in a minute.' : 'Is the API running on port 8000?'}
          </p>
        )}
        {!loading && !error && documents.length === 0 && (
          <p className="muted">No papers yet. Import one above.</p>
        )}
        {documents.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th className="num">Pages</th>
                  <th className="num">Chunks</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((d) => (
                  <tr key={d.id}>
                    <td>
                      {d.title}
                      {d.error && <div className="row-error">{d.error}</div>}
                    </td>
                    <td className="muted">
                      {d.source === 'arxiv' ? `arXiv ${d.source_ref}` : d.source_ref}
                    </td>
                    <td>
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="num">{d.num_pages ?? '–'}</td>
                    <td className="num">{d.num_chunks ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
