# Pod2Port

**From African Pods to Global Markets.** A fee-based cocoa aggregation and export-logistics hub in Akure, Ondo State, Nigeria. The hub never owns the beans: exporters buy from farmers and pay them directly, and the hub earns a fee per graded tonne for receiving, grading, tracing and shipping.

This repository has two parts, built with Vite:

| Path | What it is |
|---|---|
| `/` (`index.html`, `src/site/`) | Marketing website: a scroll-driven 3D story of a cocoa pod (Three.js, GSAP ScrollTrigger, Lenis) |
| `/app/` (`app/index.html`, `src/app/`) | The Lot Register: a simple React dashboard on Supabase, one home screen per role |

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173 for the site and http://localhost:5173/app/ for the register.

```bash
npm run build
```

builds both into `dist/`. `vercel.json` sends every `/app/*` path to the app, so deep links work.

The Supabase URL and publishable key are in `src/app/lib.js`. To point at another project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`.

## Demo accounts

The sign-in page has one-click buttons for each of these.

| Role | Sign in | Password / PIN |
|---|---|---|
| Director | director@demo.pod2port.app | pod2port-demo |
| Hub manager | manager@demo.pod2port.app | pod2port-demo |
| Grader | grader@demo.pod2port.app | pod2port-demo |
| Field officer | officer@demo.pod2port.app | pod2port-demo |
| Exporter (Ridgeway Cocoa) | client@demo.pod2port.app | pod2port-demo |
| Farmer (Bisi Akinola) | phone 0803 000 0001 | PIN 1234 |

## Who sees what

| Role | Menu |
|---|---|
| Director | Overview · Approvals · Lots · Containers · Activity |
| Hub manager | Home · Receive · Grade · Containers · Farmers |
| Grader | Home · Grade (sample codes only; no farmer names, payments or receiving) |
| Field officer | Home · Farmers (only the farmers they registered) |
| Exporter | Home · Pay farmers · My lots · Containers · Traceability |
| Farmer | Home · My money · Bank account |

## Rules the database enforces

Each role can only open its own screens; any other address sends you back to your home screen. The browser cannot write to any table. Every change goes through a Postgres function that checks the user's role, applies the rule and writes an activity log entry. Row-level security limits what each user can read: graders see no farmer identities (blind grading), field officers see only farmers they registered, exporters see only their own groups and lots, and a farmer sees only their own share of a lot.

- **No plot data, no receipt.** Cocoa is only received from active farmers with a plot cleared of forest.
- **Separation of duties.** The officer who registers a farmer cannot activate them.
- **Consent first.** A farmer cannot be registered without consent. Farms above 4 ha need a mapped boundary.
- **Automatic grading** to NEPC Table 1.11, from the cut test, by sample code only (blind):
  - Moisture above 7.5% puts the lot on hold to re-dry; foreign matter above 2% puts it on hold to clean.
  - Mouldy above 4%, defective above 6%, or placenta present means the lot is rejected.
  - Grade I: mouldy, slaty and defective each 3% or less.
  - Grade II: slaty 8% or less. Above that, Sub-grade.
- **Farmers paid in 48 hours.** Grading creates a payment for each farmer at the exporter's price, due in 48 hours. The exporter records the transfer, and the farmer confirms it or disputes it.
- **Containers.** Same exporter, same grade, exactly 200 bags of 62.5 kg. A container is only sealed once FPIS and NAQS checks are recorded. It cannot be sealed while any of that exporter's farmers has waited more than 72 hours to be paid.

## Known limits (prototype)

- Phone + PIN sign-in uses a 4-digit PIN. That is easy for farmers, but weak against guessing. It relies on Supabase Auth rate limits. Before real use, add lockout after failed attempts, or OTP.
- Demo passwords are public. Rotate or delete the demo users before using this with real data.
- Not built yet: the driver role, loading and offloading codes, and invoices. The director overview shows an estimated fee.
