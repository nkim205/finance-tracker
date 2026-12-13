/** Starter monthly plan from the budget sheet (dollars). Keys are category names. */
export const STARTER_PLAN: Record<string, number> = {
  'Rent': 1550,
  'Utilities': 225,
  'Food + Drinks': 750,
  'Household': 125,
  'Car Insurance': 125,
  'Gas': 75,
  'VA Car Tax': 20,
  'Random + Golf': 250,
  // reserves (savings kind, built up in the HYSA)
  'Concert / Travel / Hobby': 700,
  'Car Maintenance': 200,
  'Emergency Fund': 500,
  'Korea': 450,
}

/** Buffer = planned income - all expense and savings targets. */
export const buffer = (planIncome: number, targets: number[]) => planIncome - targets.reduce((s, t) => s + t, 0)
