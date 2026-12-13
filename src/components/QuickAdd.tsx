import { useState } from 'react'
import { Modal } from './ui'
import { TransactionForm } from './TransactionForm'

/** Floating "+ Add" button; opens the transaction form as a bottom sheet (mobile) or modal (desktop). */
export function QuickAdd() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Add transaction"
        title="Add a transaction"
        className="fixed bottom-20 right-4 z-40 flex h-14 items-center gap-1 rounded-full bg-indigo-600 pl-4 pr-5 text-white shadow-lg ring-4 ring-white/70 hover:bg-indigo-700 md:bottom-6 md:right-6"
      >
        <span className="text-2xl leading-none">+</span>
        <span className="text-sm font-semibold">Add</span>
      </button>
      {open && (
        <Modal title="Add transaction" onClose={() => setOpen(false)}>
          <TransactionForm onDone={() => setOpen(false)} />
        </Modal>
      )}
    </>
  )
}
