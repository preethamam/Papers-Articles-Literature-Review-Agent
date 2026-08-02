import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Gauge,
  Search,
  FileText,
  Trash2,
  Loader2,
  Upload,
  AlertCircle,
  Layers,
} from 'lucide-react'
import {
  getArticles,
  getArticle,
  listBenchmarks,
  compareBenchmark,
  batchCompareBenchmark,
  deleteBenchmark,
  type Article,
  type ArticleWithReviews,
  type BenchmarkCompareResult,
  type BenchmarkListItem,
  type BatchCompareResult,
} from '@/lib/api'
import { parserEngineLabel } from '@/lib/parseOutputDisplay'

function coverageColor(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return 'text-slate-400'
  if (pct >= 90) return 'text-emerald-600 dark:text-emerald-400'
  if (pct >= 60) return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

function MetricCard({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="text-xl font-semibold tabular-nums text-slate-800 dark:text-slate-100 mt-1">{value}</p>
      {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{hint}</p>}
    </div>
  )
}

export default function Benchmark() {
  const [articles, setArticles] = useState<Article[]>([])
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string>('')
  const [articleDetail, setArticleDetail] = useState<ArticleWithReviews | null>(null)
  const [groundTruth, setGroundTruth] = useState('')
  const [useLlm, setUseLlm] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BenchmarkCompareResult | null>(null)
  const [history, setHistory] = useState<BenchmarkListItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [dragOver, setDragOver] = useState(false)
  const [batchRunning, setBatchRunning] = useState(false)
  const [batchDragOver, setBatchDragOver] = useState(false)
  const [batchResult, setBatchResult] = useState<BatchCompareResult | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)

  const loadHistory = useCallback(() => {
    setHistoryLoading(true)
    listBenchmarks(80)
      .then(setHistory)
      .catch(() => setHistory([]))
      .finally(() => setHistoryLoading(false))
  }, [])

  useEffect(() => {
    getArticles({ sort: 'parsed_at', order: 'desc', include_xml: false })
      .then(setArticles)
      .catch(() => setArticles([]))
    loadHistory()
  }, [loadHistory])

  useEffect(() => {
    if (!selectedId) {
      setArticleDetail(null)
      return
    }
    getArticle(selectedId)
      .then(setArticleDetail)
      .catch(() => setArticleDetail(null))
  }, [selectedId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return articles.slice(0, 80)
    return articles
      .filter((a) => {
        const blob = [a.title, a.pdf_path, a.authors, a.folder].join(' ').toLowerCase()
        return blob.includes(q)
      })
      .slice(0, 80)
  }, [articles, search])

  const extractedPreview = useMemo(() => {
    const po = articleDetail?.parse_output
    const text =
      po?.normalized_text?.trim() ||
      po?.payload_json?.trim() ||
      (articleDetail?.xml?.trim()
        ? articleDetail.xml
            .replace(/<teiHeader[\s\S]*?<\/teiHeader>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        : '')
    if (!text) return null
    return text.length > 2500 ? `${text.slice(0, 2497)}…` : text
  }, [articleDetail])

  const onDropFile = async (file: File) => {
    const name = file.name.toLowerCase()
    if (!name.endsWith('.txt') && !name.endsWith('.md') && !file.type.startsWith('text/')) {
      setError('Drop a .txt or .md ground-truth file')
      return
    }
    const text = await file.text()
    setGroundTruth(text)
    setError(null)
  }

  const runCompare = async () => {
    if (!selectedId) {
      setError('Pick a library article first')
      return
    }
    if (!groundTruth.trim()) {
      setError('Paste or drop ground-truth text')
      return
    }
    setRunning(true)
    setError(null)
    setResult(null)
    try {
      const report = await compareBenchmark({
        articleId: selectedId,
        groundTruth,
        useLlm,
      })
      setResult(report)
      loadHistory()
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (e instanceof Error ? e.message : 'Compare failed')
      setError(msg)
    } finally {
      setRunning(false)
    }
  }

  const runBatch = async (files: File[]) => {
    const accepted = files.filter((f) => {
      const n = f.name.toLowerCase()
      return n.endsWith('.txt') || n.endsWith('.md') || f.type.startsWith('text/')
    })
    if (accepted.length === 0) {
      setBatchError('Drop one or more .txt / .md files (named to match library PDFs)')
      return
    }
    setBatchRunning(true)
    setBatchError(null)
    setBatchResult(null)
    try {
      const res = await batchCompareBenchmark(accepted)
      setBatchResult(res)
      loadHistory()
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (e instanceof Error ? e.message : 'Batch compare failed')
      setBatchError(msg)
    } finally {
      setBatchRunning(false)
    }
  }

  const removeHistory = async (id: number) => {
    try {
      await deleteBenchmark(id)
      setHistory((h) => h.filter((x) => x.id !== id))
      if (result?.id === id) setResult(null)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-8 pb-16">
      <div>
        <div className="flex items-center gap-2.5 mb-1">
          <Gauge className="w-6 h-6 text-blue-500" />
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
            Parser Benchmark
          </h1>
        </div>
        <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl">
          Compare a library article&apos;s parse output against ground-truth text you provide. Use this to
          debug parsers that miss sections or truncate the article.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">1. Library article</h2>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search library…"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[13px] outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 max-h-52 overflow-auto divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-400 text-center">
              No articles found. <Link to="/upload" className="text-blue-600 hover:underline">Upload</Link> a
              PDF first.
            </p>
          ) : (
            filtered.map((a) => {
              const active = a.id === selectedId
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className={`w-full text-left px-4 py-2.5 text-[13px] transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="font-medium text-slate-800 dark:text-slate-100 line-clamp-1">
                    {a.title || a.pdf_path || a.id}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {parserEngineLabel(a.parser_engine)}
                    {a.coverage_pct != null && (
                      <span className={`ml-2 ${coverageColor(a.coverage_pct)}`}>
                        auto {Math.round(a.coverage_pct)}%
                      </span>
                    )}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </section>

      {selectedId && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Extracted text (from library parse)
          </h2>
          {extractedPreview ? (
            <pre className="text-[12px] leading-relaxed whitespace-pre-wrap font-sans rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 max-h-56 overflow-auto text-slate-700 dark:text-slate-200">
              {extractedPreview}
            </pre>
          ) : (
            <p className="text-sm text-amber-600 dark:text-amber-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              This article has no extracted text yet. Re-parse it from Upload.
            </p>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          2. Ground truth (.txt / .md)
        </h2>
        <p className="text-[12px] text-slate-500 dark:text-slate-400 -mt-1">
          Upload <span className="font-medium">.txt</span> or <span className="font-medium">.md</span> ground
          truth (plain text or Markdown). Do not upload TEI/XML — both sides are compared as plain text.
        </p>
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            const f = e.dataTransfer.files?.[0]
            if (f) void onDropFile(f)
          }}
          className={`rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
            dragOver
              ? 'border-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30'
          }`}
        >
          <Upload className="w-5 h-5 mx-auto text-slate-400 mb-2" />
          <p className="text-[13px] text-slate-600 dark:text-slate-300">
            Drop a ground-truth file here, or paste below
          </p>
          <label className="inline-flex mt-2 text-[12px] text-blue-600 dark:text-blue-400 cursor-pointer hover:underline">
            Choose file
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onDropFile(f)
              }}
            />
          </label>
        </div>
        <textarea
          value={groundTruth}
          onChange={(e) => setGroundTruth(e.target.value)}
          rows={10}
          placeholder="Paste full-article ground truth text…"
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-[13px] font-mono outline-none focus:ring-2 focus:ring-blue-500/30 resize-y min-h-[160px]"
        />
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useLlm}
              onChange={(e) => setUseLlm(e.target.checked)}
              className="rounded border-slate-300"
            />
            Optional LLM similarity (OpenRouter; skipped for very long docs)
          </label>
          <button
            type="button"
            disabled={running || !selectedId || !groundTruth.trim()}
            onClick={() => void runCompare()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-[13px] font-medium disabled:opacity-40 hover:opacity-95"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Run compare
          </button>
        </div>
        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </p>
        )}
      </section>

      {result && (
        <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Coverage</p>
              <p className={`text-4xl font-bold tabular-nums ${coverageColor(result.coverage_pct)}`}>
                {result.coverage_pct}%
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1">
                {result.article_title || result.article_id} · {parserEngineLabel(result.parser_engine)}
              </p>
            </div>
            <p className="text-[11px] text-slate-400">
              {result.extracted_chars.toLocaleString()} extracted / {result.ground_truth_chars.toLocaleString()}{' '}
              GT chars (normalized)
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard label="Length ratio" value={result.length_ratio.toFixed(3)} hint="extracted ÷ ground truth" />
            <MetricCard label="Token recall" value={result.token_recall.toFixed(3)} hint="GT tokens found in extract" />
            <MetricCard label="Token precision" value={result.token_precision.toFixed(3)} hint="extract tokens in GT" />
            <MetricCard label="Token F1" value={result.token_f1.toFixed(3)} hint="precision + recall" />
            <MetricCard label="Trigram cosine" value={result.trigram_cosine.toFixed(3)} hint="char 3-gram similarity" />
            <MetricCard label="Edit similarity" value={result.edit_similarity.toFixed(3)} hint="1 − norm. Levenshtein" />
            <MetricCard label="Section hit rate" value={result.section_hit_rate.toFixed(3)} hint="GT headings found" />
          </div>
          {result.llm && (
            <div className="rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50/50 dark:bg-violet-950/30 px-4 py-3 text-[13px]">
              <p className="font-semibold text-violet-800 dark:text-violet-200 mb-1">LLM similarity</p>
              {result.llm.report ? (
                <>
                  <p className="text-slate-700 dark:text-slate-200">
                    Coverage {result.llm.report.coverage_score}% · Faithfulness {result.llm.report.faithfulness}%
                    {result.llm.model ? ` · ${result.llm.model}` : ''}
                  </p>
                  {result.llm.report.notes && (
                    <p className="text-slate-600 dark:text-slate-300 mt-1">{result.llm.report.notes}</p>
                  )}
                  {result.llm.report.omissions?.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-slate-600 dark:text-slate-300 space-y-0.5">
                      {result.llm.report.omissions.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="text-slate-600 dark:text-slate-300">
                  {result.llm.skipped
                    ? result.llm.reason || 'Skipped'
                    : result.llm.error || result.llm.reason || 'No LLM result'}
                </p>
              )}
            </div>
          )}
          {result.missing_passages.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                Missing / weak passages
              </h3>
              <ul className="space-y-2">
                {result.missing_passages.map((p, i) => (
                  <li
                    key={i}
                    className="text-[12px] leading-relaxed rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2 text-slate-700 dark:text-slate-200"
                  >
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Batch evaluate</h2>
        </div>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
          Drop many ground-truth files at once. Each file is auto-paired to a library article by matching
          the filename stem to the article&apos;s PDF name (e.g. <code>paper-1.md</code> → <code>paper-1.pdf</code>).
        </p>
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setBatchDragOver(true)
          }}
          onDragLeave={() => setBatchDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setBatchDragOver(false)
            const files = Array.from(e.dataTransfer.files ?? [])
            if (files.length) void runBatch(files)
          }}
          className={`rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
            batchDragOver
              ? 'border-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30'
          }`}
        >
          {batchRunning ? (
            <Loader2 className="w-5 h-5 mx-auto text-blue-500 animate-spin" />
          ) : (
            <Upload className="w-5 h-5 mx-auto text-slate-400 mb-2" />
          )}
          <p className="text-[13px] text-slate-600 dark:text-slate-300">
            Drop multiple .txt / .md files here, or choose files
          </p>
          <label className="inline-flex mt-2 text-[12px] text-blue-600 dark:text-blue-400 cursor-pointer hover:underline">
            Choose files
            <input
              type="file"
              multiple
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                if (files.length) void runBatch(files)
              }}
            />
          </label>
        </div>
        {batchError && (
          <p className="text-sm text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {batchError}
          </p>
        )}
        {batchResult && (
          <div className="space-y-3">
            {batchResult.matched.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-slate-500">
                      <th className="px-3 py-2 font-medium">File</th>
                      <th className="px-3 py-2 font-medium">Article</th>
                      <th className="px-3 py-2 font-medium">Coverage</th>
                      <th className="px-3 py-2 font-medium">Recall</th>
                      <th className="px-3 py-2 font-medium">F1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResult.matched.map((m) => (
                      <tr
                        key={m.id}
                        className="border-t border-slate-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300 line-clamp-1">{m.filename}</td>
                        <td className="px-3 py-2">
                          <Link
                            to={`/library/article/${m.article_id}`}
                            className="text-blue-600 dark:text-blue-400 hover:underline line-clamp-1"
                          >
                            {m.article_title || m.article_id}
                          </Link>
                        </td>
                        <td className={`px-3 py-2 tabular-nums font-medium ${coverageColor(m.coverage_pct)}`}>
                          {m.coverage_pct}%
                        </td>
                        <td className="px-3 py-2 tabular-nums text-slate-700 dark:text-slate-200">
                          {m.token_recall.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-slate-700 dark:text-slate-200">
                          {m.token_f1.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(batchResult.unmatched_truths.length > 0 || batchResult.collisions.length > 0) && (
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 px-4 py-3 text-[12px] text-slate-700 dark:text-slate-200 space-y-1">
                {batchResult.unmatched_truths.length > 0 && (
                  <p>
                    <span className="font-semibold">Unmatched files:</span>{' '}
                    {batchResult.unmatched_truths.map((u) => u.filename).join(', ')}
                  </p>
                )}
                {batchResult.collisions.length > 0 && (
                  <p>
                    <span className="font-semibold">Ambiguous stems (skipped):</span>{' '}
                    {batchResult.collisions.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">History</h2>
        {historyLoading ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-400">No benchmark runs yet.</p>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-slate-500">
                  <th className="px-3 py-2 font-medium">Article</th>
                  <th className="px-3 py-2 font-medium">Parser</th>
                  <th className="px-3 py-2 font-medium">Recall</th>
                  <th className="px-3 py-2 font-medium">LLM</th>
                  <th className="px-3 py-2 font-medium">When</th>
                  <th className="px-3 py-2 w-10" />
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr
                    key={h.id}
                    className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2.5">
                      <Link
                        to={`/library/article/${h.article_id}`}
                        className="text-blue-600 dark:text-blue-400 hover:underline line-clamp-1"
                      >
                        {h.article_title || h.article_id}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                      {parserEngineLabel(h.parser_engine)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-700 dark:text-slate-200">
                      {h.token_recall != null ? h.token_recall.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-700 dark:text-slate-200">
                      {h.llm_score != null ? `${Math.round(h.llm_score)}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">
                      {new Date(h.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => void removeHistory(h.id)}
                        className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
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
