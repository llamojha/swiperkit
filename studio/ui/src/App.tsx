import { useAppApi } from '@kirocrew/app-sdk'
import { Card, CardTitle, PageHeader } from '@kirocrew/app-sdk/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BASE, DESCRIPTION_MAX, descriptionOk, stateWords } from './lib'

type Entry = { id: string; title: string; records: number; licence: string; attribution: string; suggestedAppId: string }
type Clone = { ready: boolean; problems: string[]; contract: number | null; dirty: boolean; path: string }
type AppState = { spawnMode: 'ctx' | 'page'; clonePath: string; clone: Clone | null; catalogue: Entry[] }
type Validation = { ok: boolean; problems: string[]; appId: string | null }
type Section = Record<string, string>
type RunView = {
  run: { name: string; branch: string; worktree: string } | null
  stage?: 'running' | 'result'
  failed?: boolean
  files?: Record<string, boolean>
  log?: { state: string | null; valid: boolean; sections: Section } | null
  report?: { counts?: Record<string, number | null>; warnings?: { code: string; message: string }[]; error?: string } | null
  raw?: string | null
  dirtyNote?: string
  preview?: { state: string; url: string; output: string }
}

const btn = 'px-3 py-1.5 rounded border text-sm disabled:opacity-40'
const mono = 'text-xs whitespace-pre-wrap font-mono'

export default function SwiperKitStudio() {
  const api = useAppApi()
  const [app, setApp] = useState<AppState | null>(null)
  const [error, setError] = useState('')
  const [clonePath, setClonePath] = useState('')
  const [dataset, setDataset] = useState('')
  const [description, setDescription] = useState('')
  const [draftId, setDraftId] = useState('')
  const [brief, setBrief] = useState('')
  const [validation, setValidation] = useState<Validation | null>(null)
  const [run, setRun] = useState<RunView>({ run: null })
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  const load = useCallback(async () => {
    try {
      const s = await api.get<AppState>(`${BASE}/state`)
      setApp(s)
      setClonePath((p) => p || s.clonePath)
      setRun(await api.get<RunView>(`${BASE}/runs/current`))
    } catch (e) { fail(e) }
  }, [api])
  useEffect(() => { void load() }, [load])

  // Fallback switch (README): when the backend has no ctx.spawn it returns the task and the page posts it to /api/spawn.
  const pageSpawn = async (page: { task: string; agent: string }, attachPath: string) => {
    const res = await api.post<Record<string, string>>('/api/spawn', { task: page.task, agent: page.agent })
    const id = res.id ?? res.spawn_id ?? res.spawnId ?? ''
    await api.post(`${BASE}${attachPath}`, { spawnId: id })
  }

  // Poll every 2 seconds while drafting or running (R6.4).
  const poll = run.run && run.stage === 'running'
  useEffect(() => {
    if (!poll && !draftId) return
    const tick = async () => {
      try {
        if (draftId) {
          const d = await api.get<{ state: string; text?: string; error?: string }>(`${BASE}/brief/draft/${draftId}`)
          if (d.state === 'ready') { setBrief(d.text ?? ''); setDraftId(''); void validate(d.text ?? '') }
          if (d.state === 'failed') { setError(d.error ?? 'Draft failed.'); setDraftId('') }
        } else {
          setRun(await api.get<RunView>(`${BASE}/runs/current`))
        }
      } catch (e) { fail(e) }
    }
    timer.current = window.setInterval(tick, 2000)
    return () => { if (timer.current) window.clearInterval(timer.current) }
  }, [poll, draftId, api])

  const validate = async (text: string) => {
    try { setValidation(await api.post<Validation>(`${BASE}/brief/validate`, { text })) } catch (e) { fail(e) }
  }

  const saveClone = async () => {
    setError(''); setBusy(true)
    try {
      const c = await api.post<Clone>(`${BASE}/clone`, { path: clonePath })
      if (!c.ready) setError(c.problems.join(' '))
      await load()
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  const draft = async () => {
    setError(''); setBusy(true)
    try {
      const r = await api.post<{ id: string; page?: { task: string; agent: string } }>(`${BASE}/brief/draft`, { dataset, description })
      if (r.page) await pageSpawn(r.page, '/brief/draft/attach')
      setBrief(''); setValidation(null); setDraftId(r.id)
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  const approve = async () => {
    setError(''); setBusy(true)
    try {
      const r = await api.post<{ page?: { task: string; agent: string } }>(`${BASE}/runs`, { dataset, brief })
      if (r.page) await pageSpawn(r.page, '/runs/attach')
      setRun(await api.get<RunView>(`${BASE}/runs/current`))
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  const post = async (path: string) => {
    try { await api.post(`${BASE}${path}`, {}); setRun(await api.get<RunView>(`${BASE}/runs/current`)) } catch (e) { fail(e) }
  }

  // Preview build runs in the backend; poll while it builds.
  useEffect(() => {
    if (run.preview?.state !== 'building') return
    const id = window.setInterval(async () => {
      try { setRun(await api.get<RunView>(`${BASE}/runs/current`)) } catch (e) { fail(e) }
    }, 2000)
    return () => window.clearInterval(id)
  }, [run.preview?.state, api])

  const newRun = async () => { await post('/runs/current/release'); setDataset(''); setBrief(''); setValidation(null) }

  const clone = app?.clone
  const hasRun = !!run.run
  const stage = !app ? 'loading'
    : hasRun ? (run.stage === 'running' ? 'running' : 'result')
    : !clone?.ready ? 'setup'
    : draftId ? 'drafting'
    : brief ? 'review'
    : 'choose'

  return (
    <>
      <PageHeader title="SwiperKit Studio" subtitle="A dataset and an approved brief in, a new SwiperKit app out." />
      <div className="px-6 pb-8 overflow-y-auto flex-1 min-h-0 space-y-4">
        {error && <Card><p role="alert" className="text-sm">{error}</p></Card>}

        {stage === 'setup' && (
          <Card>
            <CardTitle>Setup</CardTitle>
            <p className="text-sm mb-2">Path to your local SwiperKit clone (needs git, node and pnpm on PATH).</p>
            <input aria-label="Clone path" className="border rounded px-2 py-1 w-full text-sm mb-2" value={clonePath}
              onChange={(e) => setClonePath(e.target.value)} placeholder="/path/to/kiroween2026" />
            <button className={btn} disabled={busy || !clonePath} onClick={saveClone}>Check clone</button>
            {clone && !clone.ready && <ul className="text-sm mt-2 list-disc ml-5">{clone.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          </Card>
        )}

        {stage === 'choose' && app && (
          <Card>
            <CardTitle>1. Choose a dataset</CardTitle>
            {clone?.dirty && <p className="text-sm mb-2">The clone has uncommitted changes. Studio builds from the committed HEAD.</p>}
            <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(240px,1fr))] mb-3">
              {app.catalogue.map((e) => (
                <label key={e.id} className="border rounded p-3 text-sm cursor-pointer">
                  <input type="radio" name="dataset" className="mr-2" checked={dataset === e.id} onChange={() => setDataset(e.id)} />
                  <strong>{e.title}</strong>
                  <div>{e.records} records, {e.licence}</div>
                  {e.attribution && <div className="opacity-70">{e.attribution}</div>}
                </label>
              ))}
            </div>
            <label className="text-sm block mb-1" htmlFor="desc">One sentence about the deck you want ({description.length}/{DESCRIPTION_MAX})</label>
            <input id="desc" className="border rounded px-2 py-1 w-full text-sm mb-2" value={description}
              onChange={(e) => setDescription(e.target.value)} />
            <button className={btn} disabled={busy || !dataset || !descriptionOk(description)} onClick={draft}>Draft brief</button>
          </Card>
        )}

        {stage === 'drafting' && <Card><CardTitle>Drafting the brief</CardTitle><p className="text-sm">The Brief writer is working. This page checks every 2 seconds.</p></Card>}

        {stage === 'review' && (
          <Card>
            <CardTitle>2. Review and approve the brief</CardTitle>
            <textarea aria-label="Brief" className={`border rounded p-2 w-full h-96 ${mono}`} value={brief}
              onChange={(e) => { setBrief(e.target.value); void validate(e.target.value) }} />
            {validation && !validation.ok && <ul className="text-sm mt-2 list-disc ml-5">{validation.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
            <div className="mt-2 flex gap-2">
              <button className={btn} disabled={busy || !validation?.ok} onClick={approve}>Approve and generate</button>
              <button className={btn} onClick={() => { setBrief(''); setValidation(null) }}>Back</button>
            </div>
          </Card>
        )}

        {(stage === 'running' || stage === 'result') && run.run && (
          <Card>
            <CardTitle>{stage === 'running' ? '3. Generating' : '4. Result'}: {run.run.name}</CardTitle>
            <p className="text-sm">Branch {run.run.branch}. Worktree {run.run.worktree}</p>
            <ul className="text-sm my-2">
              {Object.entries(run.files ?? {}).map(([f, there]) => <li key={f}>{there ? 'present' : 'waiting'}: {f}</li>)}
            </ul>
            {stage === 'running' && <p className="text-sm">The Generator is running the skill. This can take several minutes.</p>}
            {stage === 'result' && (
              <>
                <p className="text-sm font-semibold">{stateWords(run.log?.state, !!run.failed)}</p>
                {run.raw && <pre className={mono}>{run.raw}</pre>}
                {run.log && Object.entries(run.log.sections).map(([name, text]) => (
                  <div key={name} className="mt-2"><div className="text-sm font-semibold">{name}</div><pre className={mono}>{text}</pre></div>
                ))}
                {run.report?.counts && (
                  <p className="text-sm mt-2">Deck: read {run.report.counts.read}, dropped {run.report.counts.dropped}, candidates {run.report.counts.candidates}, selected {run.report.counts.selected}.</p>
                )}
                {run.report?.warnings?.map((w) => <p key={w.code} className="text-sm">Warning {w.code}: {w.message}</p>)}
                {run.dirtyNote && <p className="text-xs opacity-70 mt-2">{run.dirtyNote}</p>}
                <div className="mt-3 flex gap-2 items-center">
                  {run.log?.state === 'generated' && run.preview?.state !== 'serving' && (
                    <button className={btn} disabled={run.preview?.state === 'building'} onClick={() => post('/runs/current/preview')}>
                      {run.preview?.state === 'building' ? 'Building…' : 'Preview'}
                    </button>
                  )}
                  {run.preview?.state === 'serving' && (
                    <>
                      {/* The dashboard cannot frame 127.0.0.1 (App Kit K4), so this is a link. */}
                      <a className={btn} href={run.preview.url} target="_blank" rel="noreferrer">Open preview in browser</a>
                      <button className={btn} onClick={() => post('/runs/current/preview/stop')}>Stop preview</button>
                    </>
                  )}
                  <button className={btn} onClick={newRun}>New run</button>
                </div>
                {run.preview?.state === 'failed' && <pre className={mono}>{run.preview.output}</pre>}
              </>
            )}
            {stage === 'running' && <button className={`${btn} mt-2`} onClick={newRun}>Stop watching</button>}
          </Card>
        )}
      </div>
    </>
  )
}
