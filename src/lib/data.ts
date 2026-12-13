import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { db, selectAll } from './supabase'
import { useToast } from '../components/ui'
import type {
  Account, Budget, Category, ExtraAllocation, Fund, FundEntry, PlannedExpense,
  RecurringRule, RuleLine, Snapshot, Transaction, UserSettings,
} from './types'

const EMPTY: never[] = []

/** Query a whole table (paginated). Returns [] while loading. */
function useRows<T>(table: string, filter?: (q: any) => any, extraKey: unknown[] = []) {
  const q = useQuery({ queryKey: [table, ...extraKey], queryFn: () => selectAll<T>(table, filter) })
  return { data: (q.data ?? EMPTY) as T[], isLoading: q.isLoading }
}

export const useAccounts = () => useRows<Account>('accounts')
export const useRules = () => useRows<RecurringRule>('recurring_rules')
export const useRuleLines = () => useRows<RuleLine>('recurring_rule_lines')
export const useBudgets = () => useRows<Budget>('budgets')
export const useFunds = () => useRows<Fund>('funds')
export const useFundEntries = () => useRows<FundEntry>('fund_entries')
export const useSnapshots = () => useRows<Snapshot>('account_snapshots')
export const usePlanned = () => useRows<PlannedExpense>('planned_expenses')
export const useAllocations = () => useRows<ExtraAllocation>('extra_allocations')

export function useCategories() {
  const r = useRows<Category>('categories')
  const data = useMemo(() => [...r.data].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)), [r.data])
  return { data, isLoading: r.isLoading }
}

/** Transactions with date in [from, to] (inclusive), newest first. */
export function useTransactions(from: string, to: string) {
  const r = useRows<Transaction>('transactions', (q) => q.gte('date', from).lte('date', to), [from, to])
  const data = useMemo(() => [...r.data].sort((a, b) => b.date.localeCompare(a.date)), [r.data])
  return { data, isLoading: r.isLoading }
}

export function useSettings() {
  const q = useQuery({
    queryKey: ['user_settings'],
    queryFn: async () => {
      const { data, error } = await db().from('user_settings').select('*').maybeSingle()
      if (error) throw new Error(error.message)
      return data as UserSettings | null
    },
  })
  return { settings: q.data ?? null, isLoading: q.isLoading }
}

/** Patch the signed-in user's settings row (it exists after seeding). */
export async function saveSettings(userId: string, patch: Partial<Omit<UserSettings, 'user_id'>>) {
  const { error } = await db().from('user_settings').update(patch).eq('user_id', userId)
  if (error) throw new Error(error.message)
}

/**
 * One generic mutation wrapper: invalidates every query on success, toasts the error on failure.
 * The data set is small, so refetching everything keeps things simple.
 */
export function useMutate<V, R = unknown>(fn: (v: V) => Promise<R>, successMsg?: string) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries()
      if (successMsg) toast(successMsg)
    },
    onError: (e: Error) => toast(e.message || 'Something went wrong', 'error'),
  })
}