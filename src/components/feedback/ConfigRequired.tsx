import { Logo } from '../ui/Logo'

/**
 * Blocking screen shown when required environment variables are missing
 * entirely (no .env configured). The app fails loudly and helpfully rather
 * than sending requests nowhere.
 */
export function ConfigRequired() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink-950 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.06] bg-ink-900 p-8 shadow-panel">
        <Logo />
        <h1 className="mt-8 text-xl font-semibold tracking-tight text-zinc-50">
          Supabase configuration required
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          The app needs your project's public credentials before it can start. Create a file
          named <code className="rounded bg-ink-700 px-1.5 py-0.5 text-[12px] text-brand-300">.env.local</code>{' '}
          in the project root with:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg border border-white/[0.06] bg-ink-950 p-4 text-[12.5px] leading-6 text-zinc-300">
          <code>
            <span className="text-zinc-600"># Supabase → Project Settings → API</span>
            {'\n'}
            <span className="text-brand-300">VITE_SUPABASE_URL</span>
            <span className="text-zinc-500">=</span>https://your-project-ref.supabase.co{'\n'}
            <span className="text-brand-300">VITE_SUPABASE_ANON_KEY</span>
            <span className="text-zinc-500">=</span>your-public-anon-key
          </code>
        </pre>
        <p className="mt-4 text-[13px] leading-relaxed text-zinc-500">
          Use the <span className="text-zinc-300">anon / publishable</span> key only — never the
          service-role key. Restart the dev server after saving.
        </p>
      </div>
    </div>
  )
}
