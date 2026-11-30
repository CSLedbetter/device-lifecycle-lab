# HR to IT tickets with Merge

When HR adds a new hire or terminates someone in BambooHR, a Jira ticket with the onboarding or offboarding checklist from [`RUNBOOK.md`](../RUNBOOK.md) appears in the IT Lifecycle project. Both systems connect through [Merge](https://merge.dev)'s Unified API, so the same code would work with another HR system or ticketing tool that Merge supports.

## How it works

```
BambooHR ──sync──▶ Merge HRIS ──webhook──▶ api/merge-webhook.mjs ──▶ Merge Ticketing ──▶ Jira (ITL)
```

1. A change is made in BambooHR: a new hire with a future start date, or a termination.
2. Merge syncs the BambooHR linked account. Test linked accounts only sync when **Resync all** is clicked in the Merge dashboard.
3. Merge sends a webhook to `https://device-lifecycle-lab.caseyledbetter.com/api/merge-webhook`.
4. The function verifies the `X-Merge-Webhook-Signature` header, ignores webhooks from other linked accounts or environments, then reads employees through Merge's HRIS API.
5. For each `PENDING` employee with a future start date, and each `INACTIVE` employee terminated in the last 14 days, it creates a Jira ticket through Merge's Ticketing API, unless a ticket with that title already exists.

### Design choices

| Choice | Why |
|---|---|
| Stateless, no database | The Jira project is the record. Checking for an existing title prevents duplicate tickets when Merge retries a webhook. |
| HR id in the ticket title | Two people with the same name still get separate tickets. |
| 14-day lookback for terminations | Old sample terminations in the trial data do not turn into a flood of tickets. |
| `MAX_TICKETS_PER_RUN` cap and `DRY_RUN` mode | A bad filter cannot create hundreds of tickets. |
| Custom domain for the webhook URL | The project's `*.vercel.app` URLs are behind Vercel SSO protection, so Merge would get a login page. |
| Only the HR data the tickets need | Unused models with sensitive data (Dependent, Benefit, Employment with pay rates) are turned off in Merge. Field-level scopes are locked on Merge's free Launch plan, so the receiver reads only name, work email, status, dates, and the HR link, stores nothing, and never writes other fields into Jira. On a Professional plan, SSN, date of birth, gender, ethnicity, and marital status would also be turned off in Merge so they never leave the HR system. |

## Setup

### Merge

| Setting | Value |
|---|---|
| HRIS linked account | BambooHR (test linked account) |
| Ticketing linked account | Jira Cloud through an Atlassian OAuth 2.0 app (Merge needs partner credentials for Atlassian) |
| HRIS scopes | Employee and Group (read). Dependent, Benefit, Employment, TimeOff, TimeOffBalance, and TimesheetEntry off |
| Ticketing scopes | Ticket (read and write), Collection, User, Comment (read and write), Tag |
| Webhook | Advanced → Webhooks → the sync webhook for linked accounts, pointed at the URL above |

### Vercel environment variables

Set these in Vercel under Project → Settings → Environment Variables. None of them are committed.

| Variable | Where it comes from |
|---|---|
| `MERGE_API_KEY` | Merge → API keys (the Test key for test linked accounts) |
| `MERGE_WEBHOOK_SIGNATURE_KEY` | Merge → Advanced → Webhooks → Security |
| `MERGE_HRIS_ACCOUNT_TOKEN` | BambooHR linked account → Account token |
| `MERGE_HRIS_LINKED_ACCOUNT_ID` | BambooHR linked account → Linked Account ID |
| `MERGE_TICKETING_ACCOUNT_TOKEN` | Jira linked account → Account token |
| `MERGE_TICKET_COLLECTION_ID` | The Merge `id` of the ITL project from `GET /ticketing/v1/collections` (not the Jira `remote_id`) |
| `DRY_RUN` | `true` for the first test, then `false` |
| `ALLOWED_ACCOUNT_TYPES`, `OFFBOARDING_LOOKBACK_DAYS`, `MAX_TICKETS_PER_RUN` | Optional. Defaults: `TEST`, `14`, `5` |

## Troubleshooting log

Every issue below came up while building this. Each one is the kind of ticket a Merge customer could open.

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | Jira is missing when creating a linked account | Integrations → Jira showed "Missing credentials": Atlassian integrations need the customer's own OAuth app | Create an OAuth 2.0 app in the Atlassian developer console with Merge's callback URL, then enter the client ID and secret in Merge |
| 2 | `401 Unauthorized; scope does not match` calling Jira directly | A scoped Atlassian API token was used against the site URL | Use `https://api.atlassian.com/ex/jira/{cloudId}/...` for scoped tokens |
| 3 | Linked account shows every model as Disabled | No common models were enabled in Scopes | Enable the models in Scopes, then resync the linked account |
| 4 | `401` from a passthrough request | A Merge unified path (`/ticketing/v1/tickets`) was sent to Jira | Use the unified API for Merge paths, or the third party's native path (`/rest/api/3/project/search?name=ITL`) for passthrough |
| 5 | Unified API returns `200` with empty `results` while passthrough shows the data | The model had not synced yet. Test linked accounts only sync manually | Resync the linked account and wait for the model to show Done |
| 6 | `400 DISABLED_MODEL_WRITE` on `POST /tickets` | Read and write are separate scopes, and write was off for Ticket | Scopes → Ticketing → Edit → enable Write on Ticket |
| 7 | Employees sync but every field is `null` | Field-level scopes were off | Enable the needed fields on Employee, then resync. `include_remote_data=true` separates a Merge scope problem from a source data problem |
| 8 | A webhook to a `*.vercel.app` URL would get a login page | Vercel SSO protection covers every URL except custom domains | Point the Merge webhook at the custom domain |
| 9 | Field toggles such as `ethnicity` are grayed out, and `POST /linked-account-scopes` returns `403 Your organization does not allow modifying linked account scopes via API` | Field-level scopes are a Professional and Enterprise feature, in the dashboard and the API | Upgrade, turn off whole models that are not needed, or minimize on the receiving side |
| 10 | Webhook signature key visible in a shared screenshot | A secret was exposed outside the password manager | Regenerate the key in Merge, update it in Vercel, redeploy, and delete the unblurred screenshot |
| 11 | Secret updated in Vercel but the function still uses the old value | Environment variables are read when a deployment is built | Redeploy after changing any environment variable |
| 12 | Merge's **Send test POST request** ran the full reconcile | The test ping has no `linked_account`, and the receiver only skipped a wrong account ID, not a missing one | Skip any webhook without a linked account. Found in the production log while `DRY_RUN` was still on |
| 13 | A skipped webhook shows only `200` in Merge, and nothing explains why | Merge's webhook log does not record the **Send test POST request** button, and Vercel logs do not show response bodies | The receiver logs `Skipped: <reason>` for every webhook it ignores, so each decision shows in Vercel Logs |
| 14 | Live run returned `404 MODEL_NOT_FOUND: Collection with id ec343d37-... does not exist`, and Merge retried three times | `MERGE_TICKET_COLLECTION_ID` held the Jira linked account ID. The dry run missed it because a filter with an unknown ID just returns no tickets | Use the project's Merge `id` from `GET /ticketing/v1/collections`. The receiver now checks the collection exists before every run, dry runs included |
| 15 | `GET /tickets` returned `400 Provided filters are invalid` after the ID was corrected | Most likely a space, line break, or quotes pasted with the ID into Vercel | The receiver trims settings, rejects malformed IDs with a clear message, and falls back to filtering tickets locally if Merge still rejects the filter |
| 16 | `MERGE_TICKET_COLLECTION_ID is not a valid ID (length 35)` | One character was dropped when the ID was pasted into Vercel | Re-paste the full 36-character ID and check it first with `GET /ticketing/v1/collections/{id}`. The check from #14 and #15 turned this into a two-minute fix |

## Result

On Nov. 30, 2026, one sync created four tickets in Jira (ITL-5 to ITL-8: one onboarding and three offboarding). Sending the same webhook again created none and listed all four as already existing.

## Test it

1. Deploy with `DRY_RUN=true`. Open `https://device-lifecycle-lab.caseyledbetter.com/api/merge-webhook` in a browser and confirm it returns `{"ok":true,...}`.
2. In Merge, send the webhook's test POST, then check the function logs in Vercel.
3. In BambooHR, terminate one employee with today's date. In Merge, click **Resync all** on the BambooHR linked account.
4. Check the Vercel logs for `Reconcile result`. It should list the ticket it would create.
5. Set `DRY_RUN=false`, redeploy, and resync again. The ticket appears in the ITL project in Jira.
6. Resync once more. The log shows the ticket was skipped because it already exists.
