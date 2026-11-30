# Apple Device Lifecycle Lab

A home lab that documents how an Apple device moves through a company: onboarding, offboarding, and the inventory record that tracks it.

**Live site:** https://device-lifecycle-lab.caseyledbetter.com

## What is in here

| File | Purpose |
|---|---|
| [`RUNBOOK.md`](RUNBOOK.md) | One-page runbook for onboarding and offboarding |
| [`data/inventory.csv`](data/inventory.csv) | Asset inventory with status, owner, and warranty date |
| [`tools/inventory_report.py`](tools/inventory_report.py) | Checks the inventory rules and lists warranties that end soon |
| [`api/merge-webhook.mjs`](api/merge-webhook.mjs) | Turns HR changes in BambooHR into Jira onboarding and offboarding tickets through Merge |
| [`docs/merge-integration.md`](docs/merge-integration.md) | How the Merge integration works, its setup, and a troubleshooting log |
| [`screenshots/`](screenshots/) | Evidence from the lab |
| `index.html`, `app.js`, `styles.css` | The site, which renders the runbook and inventory from the files above |

## What was tested and what is a design

The runbook tags every step, so nothing reads as more than it is.

- **LAB:** performed on an iPhone or iPad enrolled in Jamf Now through Open Enrollment.
- **DESIGN:** the production process for company-owned Macs with zero-touch enrollment. It was not performed, because Apple Business Manager is only available to a verified organization.

Inventory rows marked `SAMPLE` are fictional. Rows marked `LAB` are real lab devices.

## Stack

Plain HTML, CSS, and JavaScript with no build step. Python 3 standard library for the report. Jamf Now free tier for device management. One Vercel Function for the Merge webhook. Hosted on Vercel.

## Run it locally

```bash
python3 -m http.server 8000        # then open http://localhost:8000
python3 tools/inventory_report.py  # inventory rules and warranty report
```

The site and the report need no environment variables. The Merge webhook needs the variables listed in [`docs/merge-integration.md`](docs/merge-integration.md), set in Vercel.
