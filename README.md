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
| Processor (Akure Grind) | processor@demo.pod2port.app | pod2port-demo |
| Licensed buying agent (Oyelaran Trading) | agent@demo.pod2port.app | pod2port-demo |
| Farmer (Bisi Akinola) | phone 0803 000 0001 | PIN 1234 |
| Driver (Musa Danjuma, free) | phone 0803 999 0001 | PIN 2468 |
| Driver (Chidi Okafor, on a trip) | phone 0803 999 0002 | PIN 1357 |

**Buyers.** Exporters, processors and licensed buying agents all use the buyer dashboard (orders, farmer payments, My cocoa, containers, traceability). The difference: only an exporter's containers need FPIS and NAQS certificates before sealing, because the others stay in Nigeria. The dashboard says which kind of buyer you are.

**Prices and what a buyer owes.** Each buyer has a price per grade in ₦/kg, which it pays farmers directly, and a hub fee in ₦ per graded tonne, which it pays the hub. The buyer sets its own prices on Pay farmers; the director can set any buyer's prices and is the only one who sets the hub fee (Exporters → Prices). Prices are fixed on the lot when it is received, so a later change never alters what an already-delivered farmer is paid. At grading, each farmer's payment = their kg × the lot's price for its grade, due in 48 hours. Every change is kept in `price_changes`.

**Who sells to whom.** A buyer has many farmer groups; a group sells to one buyer per season (set on the Groups page by the hub manager or director); a farmer belongs to one group. So buyer → farmers is one-to-many, and each farmer has one buyer at a time.

**Welcome.** A new account sees a one-time welcome dialog with tips for its role (stored as `profiles.welcomed_at`). Demo accounts see it once per browser.

**Website enquiries.** The contact form on the public site saves to `enquiries` through `submit_enquiry` (anyone can send; length checks and a per-email and hourly limit). Director and hub manager read them on the Enquiries page and mark them answered.

## Who sees what

| Role | Menu |
|---|---|
| Director | Overview · Exporters · Orders · Lots · Containers · Groups · Activity (plus Farmers, Drivers, Traceability from Home) |
| Hub manager | Home · Receive · Grade · Orders · Containers · Drivers · Farmers · Groups (plus Lots, Exporters from Home) |
| Grader | Home · Grade (sample codes only; no farmer names, payments or receiving) |
| Field officer | Home · Farmers (only the farmers they registered) |
| Exporter | Home · Orders · Pay farmers · My cocoa · Containers · Traceability |
| Farmer | Home · My money · Bank account |
| Driver | My trips (current trip, delivery code entry, full trip history: every trip given, on the road or delivered, with totals and average trip time) |

The public landing page has a **cocoa calendar** section (07 · Seasons, linked from the nav and a "what's in season now" pill in the hero): this month's phase, the next change, a 12-month chart, the three seasons explained, and what the month means for farmers, exporters and the hub. Inside the app, every home page except the driver's shows a **cocoa season card**: a 12-month strip of the typical Nigerian pattern (main crop Oct–Mar, light crop May–Jul, tapering and lean months between), with the current month marked, the next change in season, and a tip for that role. The volumes are an illustrative typical pattern, not hub records.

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
- **Farmer groups and their exporter.** Each farmer group (co-op) sells to one exporter for the season. The hub manager or director records that link on the Groups page. Cocoa a group delivers becomes that exporter's lot when it is received. A group's exporter cannot be changed while it has cocoa waiting to be graded, and cocoa already received stays with the exporter it was received for.
- **Orders.** An approved exporter orders by grade, number of containers (200 bags each), delivery place and date (at least 3 days ahead). The hub manager or director accepts the order, which opens that many containers for the exporter with the grade and delivery place already filled in. Containers can only be opened for an accepted order. An empty, unsealed container can be removed; it can then be reopened for its order, or declines it with a reason the exporter sees. An order is marked delivered when all its containers are delivered.
- **Containers.** Same exporter, same grade, exactly 200 bags of 62.5 kg. FPIS and NAQS issue the certificates; the hub manager records the certificate number, inspector and date (no future dates). A container is only sealed once both are recorded. It cannot be sealed while any of that exporter's farmers has waited more than 72 hours to be paid.
- **Dispatch and delivery.** The hub manager dispatches a sealed container to an active driver who has a PIN and is not on another trip. The system issues a waybill number (WB-…) and a secret 6-digit delivery code. Only the exporter can read the code. At the gate, the exporter checks the seal and gives the driver the code. The driver enters the code together with the receiver's full name, position and (optionally) phone number to finish the trip. The exporter, hub and director see who received it, so a delivery to someone outside the company is spotted at once. Five wrong codes lock the trip until the hub manager issues a new code. If the driver's phone fails, the exporter can confirm the delivery themselves, and must also name who received it.
- **Suspensions (always with a reason, always logged).** The hub manager or director suspends and restores farmers and drivers. Only the director suspends and restores exporters. A suspended farmer cannot deliver cocoa but is still paid for cocoa already delivered. A suspended driver cannot be given a trip. A suspended exporter cannot order and cannot have cocoa received for them.

## Known limits (prototype)

- Phone + PIN sign-in uses a 4-digit PIN. That is easy for farmers, but weak against guessing. It relies on Supabase Auth rate limits. Before real use, add lockout after failed attempts, or OTP.
- Demo passwords are public. Rotate or delete the demo users before using this with real data.
- Not built yet: invoices (the director overview shows an estimated fee), live truck location, and uploading photos of the paper FPIS/NAQS certificates.
- Orders are filled only from cocoa delivered by the exporter's own farmer groups. The hub shows how much graded cocoa is free for that exporter, but it does not stop the manager accepting more than can be supplied.
