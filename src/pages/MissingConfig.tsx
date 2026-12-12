export default function MissingConfig() {
  return (
    <div className="mx-auto max-w-md p-6">
      <div className="card mt-12">
        <h1 className="mb-2 text-xl font-bold">Almost there: missing configuration</h1>
        <p className="mb-3 text-sm text-slate-600">
          This app needs your Supabase project URL and anon key. They were not found at build time.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>
            Locally: copy <code>.env.example</code> to <code>.env.local</code>, fill in{' '}
            <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then restart <code>npm run dev</code>.
          </li>
          <li>
            On GitHub Pages: add both as repository <strong>Variables</strong> (Settings → Secrets and variables → Actions →
            Variables) and re-run the deploy workflow.
          </li>
        </ul>
        <p className="mt-3 text-sm text-slate-500">See the README for step-by-step instructions.</p>
      </div>
    </div>
  )
}
