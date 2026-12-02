
### Browser UI checks

From the repository root, run `npm ci`, `npm run build:sdk`, then
`npx playwright install --with-deps chromium` and `npm run test:e2e -w app`.
The suite starts its own development server on port 3100 and checks responsive
layouts, interactions, reduced motion, keyboard behavior and automated WCAG
rules. One management-flow test uses a simulated wallet and mocked RPC; these
checks do not replace testing with actual wallets, transactions, devices or
assistive technologies. Do not run an app build against the same `.next`
directory while the test server is running.
