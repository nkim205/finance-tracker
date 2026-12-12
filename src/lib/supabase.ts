import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const hasConfig = Boolean(url && key)

// Guarded: createClient throws on empty values, which would white-screen the app.
const client: SupabaseClient | null = hasConfig ? createClient(url!, key!) : null

/** The Supabase client. Only call after the config check in <App/>. */
export function db(): SupabaseClient {
  if (!client) throw new Error('Supabase is not configured')
  return client
}

/** Fetch every row of a table, paging past Supabase's 1000-row default limit. */
export async function selectAll<T>(table: string, filter?: (q: any) => any): Promise<T[]> {
  const PAGE = 1000
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    let q: any = db().from(table).select('*')
    if (filter) q = filter(q)
    const { data, error } = await q.order('id').range(from, from + PAGE - 1)
    if (error) throw error
    out.push(...(data as T[]))
    if (data.length < PAGE) return out
  }
}

/** Throws a Supabase error as a real Error so react-query / toasts show a message. */
export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}
