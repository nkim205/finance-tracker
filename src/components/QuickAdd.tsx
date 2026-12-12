import { useState } from 'react'
import { Modal } from './ui'
import { TransactionForm } from './TransactionForm'

/** Floating + button; opens the transaction form as a bottom sheet (mobile) or modal (desktop). */
export function QuickAdd() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Add transaction"
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-3xl text-white shadow-lg hover:bg-indigo-700 md:bottom-6 md:right-6"
      >
        +
      </button>
      {open && (
        <Modal title="Add transaction" onClose={() => setOpen(false)}>
          <TransactionForm onDone={() => setOpen(false)} />
        </Modal>
      )}
    </>
  )
}
