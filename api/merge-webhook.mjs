// Merge webhook receiver: HR changes in BambooHR become IT tickets in Jira.
//
// Flow: BambooHR -> Merge HRIS sync -> Merge webhook -> this function
//       -> Merge HRIS API (read employees) -> Merge Ticketing API (create Jira tickets)
//
// The function is stateless. It never stores data. Duplicate tickets are prevented
// by checking the Jira project for an existing ticket with the same title first.
//
// Environment variables (set in Vercel, never committed):
//   MERGE_API_KEY                 Merge API key (Test key for test linked accounts)
//   MERGE_WEBHOOK_SIGNATURE_KEY   Advanced -> Webhooks -> Security in the Merge dashboard
//   MERGE_HRIS_ACCOUNT_TOKEN      Account token of the BambooHR linked account
//   MERGE_HRIS_LINKED_ACCOUNT_ID  Linked Account ID of the BambooHR linked account
//   MERGE_TICKETING_ACCOUNT_TOKEN Account token of the Jira linked account
//   MERGE_TICKET_COLLECTION_ID    Merge id (not remote_id) of the Jira project
//   ALLOWED_ACCOUNT_TYPES         Optional. Default "TEST". Use "PRODUCTION" in prod.
//   OFFBOARDING_LOOKBACK_DAYS     Optional. Default 14.
//   MAX_TICKETS_PER_RUN           Optional. Default 5. A safety cap.
//   DRY_RUN                       Optional. "true" logs what would be created and creates nothing.

import { createHmac, timingSafeEqual } from "node:crypto";

const MERGE_BASE = "https://api.merge.dev/api";

export async function POST(request) {
  const rawBody = await request.text();

  // 1. Reject anything that is not signed by Merge.
  if (!isValidSignature(rawBody, request.headers.get("x-merge-webhook-signature"))) {
    console.warn("Rejected webhook: missing or invalid X-Merge-Webhook-Signature");
    return json({ ok: false, error: "invalid signature" }, 401);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ ok: false, error: "body is not JSON" }, 400);
  }

  const event = payload?.hook?.event ?? "unknown";
  const linkedAccount = payload?.linked_account ?? {};
  console.log(`Webhook received: event=${event} linked_account=${linkedAccount.id ?? "none"}`);

  // 2. Ignore webhooks from the wrong environment (test vs production).
  const allowedTypes = (process.env.ALLOWED_ACCOUNT_TYPES ?? "TEST")
    .split(",")
    .map((t) => t.trim().toUpperCase());
  if (linkedAccount.account_type && !allowedTypes.includes(String(linkedAccount.account_type).toUpperCase())) {
    return skip(`account_type ${linkedAccount.account_type} not allowed`);
  }

  // 3. Only act on the BambooHR linked account. The Jira account also sends webhooks,
  //    and Merge's "Send test POST request" ping has no linked account at all.
  if (!linkedAccount.id) {
    return skip("no linked account in payload (test ping)");
  }
  if (linkedAccount.id !== requireEnv("MERGE_HRIS_LINKED_ACCOUNT_ID")) {
    return skip(`not the HRIS linked account (${linkedAccount.id})`);
  }

  try {
    const result = await reconcile();
    console.log("Reconcile result:", JSON.stringify(result));
    return json({ ok: true, event, ...result });
  } catch (err) {
    // A 500 makes Merge retry later, which is what we want for a temporary API error.
    console.error("Reconcile failed:", err.message);
    return json({ ok: false, error: err.message }, 500);
  }
}

// A GET is handy for checking the deploy without sending a webhook.
export function GET() {
  return json({ ok: true, service: "merge-webhook", expects: "POST from Merge" });
}

// ---------------------------------------------------------------------------

export function isValidSignature(rawBody, receivedSignature) {
  const key = process.env.MERGE_WEBHOOK_SIGNATURE_KEY;
  if (!key || !receivedSignature) return false;
  // Merge signs the raw UTF-8 body with HMAC-SHA256 and sends it URL-safe base64 encoded.
  const expected = createHmac("sha256", key).update(rawBody, "utf8").digest("base64url");
  const a = Buffer.from(normalizeB64(expected));
  const b = Buffer.from(normalizeB64(receivedSignature));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Compare without padding so "abc=" and "abc" match.
function normalizeB64(value) {
  return String(value).trim().replace(/=+$/, "");
}

async function reconcile() {
  await checkConfig();
  const lookbackDays = Number(process.env.OFFBOARDING_LOOKBACK_DAYS ?? 14);
  const maxTickets = Number(process.env.MAX_TICKETS_PER_RUN ?? 5);
  const dryRun = String(process.env.DRY_RUN ?? "false").toLowerCase() === "true";
  const now = new Date();
  const cutoff = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

  // New hires: PENDING with a start date today or later.
  const pending = await listEmployees({ employment_status: "PENDING" });
  const onboarding = pending.filter((e) => e.start_date && new Date(e.start_date) >= startOfDay(now));

  // Leavers: INACTIVE with a termination date inside the lookback window.
  // The window keeps old sample terminations from turning into a flood of tickets.
  const inactive = await listEmployees({ employment_status: "INACTIVE" });
  const offboarding = inactive.filter((e) => e.termination_date && new Date(e.termination_date) >= cutoff);

  const planned = [
    ...onboarding.map((e) => ({ kind: "Onboarding", employee: e })),
    ...offboarding.map((e) => ({ kind: "Offboarding", employee: e })),
  ];

  const existingTitles = await listExistingTicketTitles();
  const created = [];
  const skipped = [];

  for (const item of planned) {
    const title = ticketTitle(item.kind, item.employee);
    if (existingTitles.has(title)) {
      skipped.push({ title, reason: "ticket already exists" });
      continue;
    }
    if (created.length >= maxTickets) {
      skipped.push({ title, reason: `MAX_TICKETS_PER_RUN (${maxTickets}) reached` });
      continue;
    }
    if (dryRun) {
      created.push({ title, dryRun: true });
      continue;
    }
    const ticket = await createTicket(title, ticketDescription(item.kind, item.employee));
    created.push({ title, ticket_url: ticket?.ticket_url ?? null });
  }

  return { dryRun, onboardingFound: onboarding.length, offboardingFound: offboarding.length, created, skipped };
}

// The BambooHR id in the title makes it unique, even for two people with the same name.
function ticketTitle(kind, e) {
  const name = e.display_full_name || [e.first_name, e.last_name].filter(Boolean).join(" ") || "Unknown";
  return `${kind}: ${name} (HR #${e.remote_id})`;
}

function ticketDescription(kind, e) {
  const name = e.display_full_name || `${e.first_name ?? ""} ${e.last_name ?? ""}`.trim();
  const facts = [
    `Employee: ${name}`,
    `Work email: ${e.work_email ?? "not set"}`,
    kind === "Onboarding" ? `Start date: ${formatDate(e.start_date)}` : `Termination date: ${formatDate(e.termination_date)}`,
    `HR record: ${e.employee_url ?? "n/a"}`,
  ];
  const steps =
    kind === "Onboarding"
      ? [
          "Assign a device from inventory (status in_stock) and record it in data/inventory.csv",
          "Assign the device to the new hire's Blueprint in the MDM",
          "Create the identity provider account before the start date",
          "Confirm the device checked in and is compliant on day one",
          "Update inventory: status assigned, owner, assigned date",
        ]
      : [
          "Suspend the user in the identity provider and revoke active sessions",
          "Set the inventory status to offboarding",
          "Send the MDM Lock command and confirm the device locked",
          "Send a prepaid return box and track it",
          "Wipe the device or remove management, and record which",
          "Update inventory: clear the owner, set in_stock or retired",
        ];
  return [
    `${kind} ticket created automatically from an HR change synced through Merge.`,
    "",
    ...facts,
    "",
    "Checklist (from RUNBOOK.md):",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Merge API helpers

async function mergeGet(path, accountToken, params = {}) {
  const url = new URL(`${MERGE_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: mergeHeaders(accountToken) });
  if (!res.ok) throw new Error(`GET ${path} returned ${res.status}: ${await safeText(res)}`);
  return res.json();
}

// Follows the "next" cursor until every page is read.
async function listAll(path, accountToken, params) {
  const results = [];
  let cursor;
  for (let page = 0; page < 50; page++) {
    const data = await mergeGet(path, accountToken, { ...params, page_size: 100, cursor });
    results.push(...(data.results ?? []));
    if (!data.next) break;
    cursor = data.next;
  }
  return results;
}

function listEmployees(params) {
  return listAll("/hris/v1/employees", requireEnv("MERGE_HRIS_ACCOUNT_TOKEN"), params);
}

async function listExistingTicketTitles() {
  const token = requireEnv("MERGE_TICKETING_ACCOUNT_TOKEN");
  const collectionId = requireEnv("MERGE_TICKET_COLLECTION_ID");
  let tickets;
  try {
    tickets = await listAll("/ticketing/v1/tickets", token, { collection_ids: collectionId });
  } catch (err) {
    // If Merge rejects the collection filter, read every ticket and filter here instead.
    if (!String(err.message).includes(" 400")) throw err;
    console.warn(`Collection filter rejected, filtering locally: ${err.message}`);
    tickets = (await listAll("/ticketing/v1/tickets", token, {})).filter((t) =>
      (t.collections ?? []).includes(collectionId),
    );
  }
  return new Set(tickets.map((t) => t.name));
}

async function createTicket(name, description) {
  const res = await fetch(`${MERGE_BASE}/ticketing/v1/tickets`, {
    method: "POST",
    headers: { ...mergeHeaders(requireEnv("MERGE_TICKETING_ACCOUNT_TOKEN")), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: {
        name,
        description,
        ticket_type: "Task",
        collections: [requireEnv("MERGE_TICKET_COLLECTION_ID")],
      },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.errors?.length) {
    throw new Error(`POST /tickets returned ${res.status}: ${JSON.stringify(body?.errors ?? body)}`);
  }
  return body.model;
}

function mergeHeaders(accountToken) {
  return {
    Authorization: `Bearer ${requireEnv("MERGE_API_KEY")}`,
    "X-Account-Token": accountToken,
    Accept: "application/json",
  };
}

// ---------------------------------------------------------------------------
// Small utilities

// Trims spaces, line breaks, and wrapping quotes, which are easy to paste into Vercel by accident.
function requireEnv(name) {
  const value = String(process.env[name] ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Catches a wrong or malformed ID before any ticket is read or written, in dry runs too.
async function checkConfig() {
  const collectionId = requireEnv("MERGE_TICKET_COLLECTION_ID");
  if (!UUID.test(collectionId)) {
    throw new Error(`MERGE_TICKET_COLLECTION_ID is not a valid ID (length ${collectionId.length}). Paste the Merge id from GET /ticketing/v1/collections with no spaces or quotes.`);
  }
  const res = await fetch(`${MERGE_BASE}/ticketing/v1/collections/${collectionId}`, {
    headers: mergeHeaders(requireEnv("MERGE_TICKETING_ACCOUNT_TOKEN")),
  });
  if (res.status === 404) {
    throw new Error(`MERGE_TICKET_COLLECTION_ID ${collectionId} is not a collection on the Jira linked account. Use the Merge id of the project, not a linked account ID or the Jira remote_id.`);
  }
  if (!res.ok) throw new Error(`GET /collections/${collectionId} returned ${res.status}: ${await safeText(res)}`);
}

// A skipped webhook still returns 200, so Merge does not treat it as a failed delivery.
// The reason is logged because Vercel logs do not show response bodies.
function skip(reason) {
  console.log(`Skipped: ${reason}`);
  return json({ ok: true, skipped: reason });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function startOfDay(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function formatDate(value) {
  return value ? String(value).slice(0, 10) : "not set";
}

async function safeText(res) {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}
