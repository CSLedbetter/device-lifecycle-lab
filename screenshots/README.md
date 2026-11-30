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

Blur account tokens, API keys, the webhook signature key, and the Atlassian client secret before committing.

| File | What it shows |
|---|---|
| `merge-01-linked-accounts.png` | Both test linked accounts (BambooHR and Jira) showing Linked with no issues |
| `merge-02-jira-missing-credentials.png` | Integrations → Jira showing "Missing credentials" (troubleshooting #1) |
| `merge-03-scopes-disabled.png` | A linked account with every model Disabled (troubleshooting #3) |
| `merge-04-disabled-model-write.png` | The `400 DISABLED_MODEL_WRITE` response (troubleshooting #6) |
| `merge-05-ticketing-scopes.png` | Ticketing scopes after the fix, with Ticket read and write enabled |
| `merge-06a-sensitive-fields-before.png` | `/employees` returning gender, ethnicity, marital status, and date of birth |
| `merge-06-field-scopes-plan-locked.png` | Employee field toggles grayed out on the Launch plan (troubleshooting #9) |
| `merge-07-first-ticket.png` | The `201` response and ITL-4 in Jira |
| `merge-08-bamboohr-termination.png` | The test termination entered in BambooHR |
| `merge-09-vercel-log.png` | The Vercel function log showing `Reconcile result` |
| `merge-10-jira-offboarding-ticket.png` | The automatic offboarding ticket in Jira with its checklist |
| `merge-11-duplicate-skipped.png` | A second resync where the log shows the ticket was skipped as a duplicate |
