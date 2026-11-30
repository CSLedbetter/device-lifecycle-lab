# Screenshots

Evidence for the steps tagged LAB in the runbook. Crop or blur anything personal before committing: serial numbers, phone number, Apple Account email, and the Open Enrollment access code.

| File | What it shows |
|---|---|
| `01-apns.png` | Jamf Now APNs page showing the certificate is active |
| `02-blueprint.png` | The baseline Blueprint settings |
| `03-enrolled.png` | The lab device listed in the Jamf Now Devices page |
| `04-policy-on-device.png` | The device showing the management profile or enforced passcode rule |
| `05-lock.png` | The Lock command sent in Jamf Now |
| `06-offboarded.png` | The device wiped, or removed from management |

## Merge integration

Tokens, API keys, the webhook signature key, and personal emails are blurred. HR records are BambooHR's sample data.

| File | What it shows |
|---|---|
| `merge-01-linked-accounts.png` | Both test linked accounts (BambooHR and Jira) Linked with no issues |
| `merge-04-disabled-model-write.png` | The `400 DISABLED_MODEL_WRITE` response (troubleshooting #6) |
| `merge-05-ticketing-scopes.png` | Ticketing scopes after the fix, with Ticket read and write enabled |
| `merge-06a-sensitive-fields-before.png` | `/employees` returning gender, ethnicity, marital status, and date of birth |
| `merge-06b-field-scopes-plan-locked.png` | Employee field toggles grayed out on the Launch plan (troubleshooting #9) |
| `merge-06c-scopes-api-403.png` | `POST /linked-account-scopes` returning 403 on the Launch plan (troubleshooting #9) |
| `merge-07-bamboohr-termination.png` | The test termination entered in BambooHR |
| `merge-08a-vercel-env-vars.png` | The seven environment variables in Vercel, values hidden |
| `merge-08b-webhook-config.png` | The webhook pointed at the custom domain |
| `merge-09a-merge-webhook-log.png` | Merge's log of the `LinkedAccount.sync_completed` delivery with 200 OK |
| `merge-09b-merge-webhook-detail.png` | The webhook payload Merge sent |
| `merge-10-jira-offboarding-ticket.png` | ITL-6, the automatic offboarding ticket with its checklist |
| `merge-11-duplicate-skipped.png` | A second send where every ticket was skipped as a duplicate |
