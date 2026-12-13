import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { db } from '../lib/supabase'

/** Seeds default categories once after login (server-side idempotent) before rendering the app. */
export function SeedGate({ children }: { children: ReactNode }) {
  const seed = useQuery({
    queryKey: ['seed'],
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { error } = await db().rpc('ensure_default_categories')
      if (error) throw new Error(error.message)
      return true
    },
  })

  if (seed.isLoading) return <p className="p-8 text-center text-slate-500">Setting up your account…</p>
  if (seed.error) {
    return (
      <div className="mx-auto max-w-md p-6">
        <div className="card mt-12 space-y-2">
          <h1 className="text-lg font-bold text-red-600">Could not set up your account</h1>
          <p className="text-sm text-slate-600">
            {(seed.error as Error).message}. This usually means the database migrations have not been run yet. In the
            Supabase dashboard open SQL Editor, paste <code>supabase/all.sql</code>, and click Run. Then reload.
          </p>
          <button className="btn" onClick={() => seed.refetch()}>Try again</button>
        </div>
      </div>
    )
  }
  return <>{children}</>
}
