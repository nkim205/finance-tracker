import { createContext, useContext, useState, type ReactNode } from 'react'
import { currentMonth } from './dates'

interface MonthCtx { month: string; setMonth: (m: string) => void }
const Ctx = createContext<MonthCtx>({ month: currentMonth(), setMonth: () => {} })

/** The selected month (yyyy-MM-01), shared across pages. */
export function MonthProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState(currentMonth())
  return <Ctx.Provider value={{ month, setMonth }}>{children}</Ctx.Provider>
}

export const useMonth = () => useContext(Ctx)
