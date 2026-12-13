import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useRuleLines, useRules } from './data'
import { materializeMonths } from './materialize'
import { useToast } from '../components/ui'

/** When viewing a month, make sure its recurring occurrences exist (deduped per month + rule signature). */
export function useEnsureMonth(month: string) {
  const rules = useRules()
  const lines = useRuleLines()
  const qc = useQueryClient()
  const toast = useToast()
  const done = useRef('')

  useEffect(() => {
    if (rules.isLoading || lines.isLoading) return
    const signature = month + JSON.stringify([rules.data, lines.data])
    if (done.current === signature) return
    done.current = signature
    materializeMonths(rules.data, lines.data, [month])
      .then((inserted) => {
        if (inserted > 0) qc.invalidateQueries({ queryKey: ['transactions'] })
      })
      .catch((e: Error) => toast(`Recurring: ${e.message}`, 'error'))
  }, [month, rules.data, lines.data, rules.isLoading, lines.isLoading, qc, toast])
}
