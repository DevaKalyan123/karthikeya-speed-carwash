# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.


# Karthikeya client feedback update — 30 November 2026

Replace only the included files. Copy frontend/src into your actual frontend source directory (frontend/frontend-vite/src). Keep existing .env, database, services and website assets. Restart Flask and Vite. No new database columns are needed; this update assumes the previous Car/Bike migration has been applied. The supplied models permit booking_source="Admin" and existing payment code "UPI". If a separately installed database constraint rejects Admin, inspect that constraint before changing it.

* Billing shows the vehicle registration number alongside invoice number and in the payment dialog.
* Admin Requests → Add Service Request opens the existing booking form under /admin/book. Admin and management use walk-in customer lookup, not the admin's own customer account. The new booking is pending until the existing admin acceptance process (if scheduled); unscheduled bookings can proceed to billing as before. Other customer/management authorization stays unchanged.
* Admin Requests → Edit Vehicle Number corrects pending unbilled request's registered vehicle in place. It affects all linked requests because vehicle numbers are stored on the master vehicle record. Duplicate numbers are rejected; no vehicle ownership is reassigned. Existing Customers → Edit remains available for master data corrections.
* Payment method is labelled PP everywhere in the updated payment screens and invoice PDF; internally UPI remains the code, preserving existing reports and records. No transaction ID input is requested. Existing saved references remain visible historically.
* Admin enters the final actual tip (optional; customer proposed tip prefilled). Total = net service amount + tip. Received amount must match the remaining balance exactly. Payment and invoice update are committed together. Existing payments, paid invoices, cancelled/deleted invoices and duplicate payment prevention remain protected. An already recorded partial payment prevents changing the tip.

## Manual acceptance checklist

1. Log in as admin, open Requests → Add Service Request, book a walk-in Car/Bike and approve it. Log in as employee and create another booking with the same time. Confirm both.
2. Correct the wrong number on a pending request; check admin requests/customer history and test that an existing vehicle number is rejected.
3. Generate invoice; confirm that Billing table and modal show the correct number.
4. For an unpaid ₹500 bill, enter ₹50 tip and actual received amount ₹550, choose PP, confirm verified receipt and close the bill with no transaction ID. Verify customer PDF, paid bill and dashboard revenue/tips.
5. Confirm a customer-requested payment; the proposed tip is prefilled, not added twice. Test direct Cash, invalid tips, wrong amount, already-paid bill and cancelled bill.

Do not clear production records automatically. After final validation, back up the database and confirm which records are test data before a separate cleanup.



# Modern admin management pages

Copy all eight files under `frontend/frontend-vite/src/pages/admin` into the existing project. This introduces a shared visual header and stylesheet while retaining the existing API integrations. The original admin sidebar, dashboard, requests page and QR component are not changed. No backend/database/npm changes are required.

Customers, Billing, Services, Management Staff, Password Reset Requests and Settings receive blue gradient headers, actual-data metric cards where applicable, animated entrance, icons, styled tables and dialogs, and mobile-friendly horizontal table scrolling. The existing actions, filters, security verification and payment checks are preserved. Financial counts are based on the selected invoice date; customer metrics are based on matching customers, not daily visits. Verify all six pages and their actions in your running application before deployment.
