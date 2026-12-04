/**
 * The live site is a portfolio project: payments run in Razorpay's test mode, and two shared
 * demo logins let visitors look around without signing up. Set VITE_TEST_MODE=false for a real shop.
 */
export const TEST_MODE = import.meta.env.VITE_TEST_MODE !== 'false'

/** Public on purpose: the server refuses any change to these accounts (see DemoAccounts.java). */
export const DEMO_LOGINS = [
  {
    key: 'reader',
    label: 'Demo reader',
    sub: 'Shop, read and fill the shelves',
    identifier: 'demo.reader@example.com',
    password: 'DemoReader@2026',
  },
  {
    key: 'admin',
    label: 'Demo admin',
    sub: 'Look around the admin panel (read-only)',
    identifier: 'demo.admin@example.com',
    password: 'DemoAdmin@2026',
  },
]
