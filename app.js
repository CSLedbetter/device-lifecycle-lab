// Renders the inventory table from data/inventory.csv and the runbook from RUNBOOK.md,
// so the site and the repo share one source for each.

const WARN_DAYS = 90;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function parseCsv(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const keys = head.split(",");
  return lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(keys.map((k, i) => [k, (cells[i] || "").trim()]));
  });
}

function warrantyCell(row) {
  if (!row.warranty_end) return "";
  const days = Math.round((new Date(row.warranty_end) - new Date()) / 86400000);
  if (row.status === "retired") return esc(row.warranty_end);
  if (days < 0) return `<span class="ended">${esc(row.warranty_end)} (ended)</span>`;
  if (days <= WARN_DAYS) return `<span class="soon">${esc(row.warranty_end)} (${days} days)</span>`;
  return esc(row.warranty_end);
}

function renderInventory(rows) {
  const select = document.getElementById("status");
  const statuses = [...new Set(rows.map((r) => r.status))].sort();
  select.insertAdjacentHTML("beforeend", statuses.map((s) => `<option>${esc(s)}</option>`).join(""));

  const active = rows.filter((r) => r.status !== "retired");
  const soon = active.filter((r) => r.warranty_end && (new Date(r.warranty_end) - new Date()) / 86400000 <= WARN_DAYS).length;
  const stats = [
    [rows.length, "devices tracked"],
    [rows.filter((r) => r.status === "assigned").length, "assigned"],
    [rows.filter((r) => r.status === "in_stock").length, "ready to assign"],
    [soon, `warranty ended or ends in ${WARN_DAYS} days`],
  ];
  document.getElementById("stats").innerHTML = stats.map(([n, label]) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`).join("");

  const body = document.querySelector("#assets tbody");
  const draw = () => {
    const shown = rows.filter((r) => !select.value || r.status === select.value);
    body.innerHTML = shown.map((r) => `<tr>
      <td class="tag">${esc(r.asset_tag)}</td><td>${esc(r.model)}</td>
      <td><span class="pill s-${esc(r.status)}">${esc(r.status.replace("_", " "))}</span></td>
      <td>${esc(r.owner)}</td><td>${warrantyCell(r)}</td><td>${esc(r.mdm_enrolled)}</td></tr>`).join("");
  };
  select.addEventListener("change", draw);
  draw();
}

// Small Markdown renderer: headings, ordered and bullet lists, tables, bold, code, tags.
function inline(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*\[LAB\]\*\*/g, '<span class="badge lab">LAB</span>')
    .replace(/\*\*\[DESIGN\]\*\*/g, '<span class="badge design">DESIGN</span>')
    .replace(/\[LAB\]/g, '<span class="badge lab">LAB</span>')
    .replace(/\[DESIGN\]/g, '<span class="badge design">DESIGN</span>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function renderMarkdown(md) {
  const out = [];
  let list = null;
  let table = false;
  const close = () => {
    if (list) { out.push(`</${list}>`); list = null; }
    if (table) { out.push("</tbody></table>"); table = false; }
  };
  for (const line of md.split(/\r?\n/)) {
    let m;
    if ((m = line.match(/^(#{1,3}) (.*)/))) {
      close();
      const level = m[1].length + 1; // page already has an h1
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    } else if ((m = line.match(/^\d+\. (.*)/))) {
      if (list !== "ol") { close(); out.push("<ol>"); list = "ol"; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^- (.*)/))) {
      if (list !== "ul") { close(); out.push("<ul>"); list = "ul"; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if (line.startsWith("|")) {
      const cells = line.slice(1, -1).split("|").map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue;
      if (!table) {
        close();
        out.push(`<table><thead><tr>${cells.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>`);
        table = true;
      } else {
        out.push(`<tr>${cells.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`);
      }
    } else if (line.trim() === "") {
      close();
    } else {
      close();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  close();
  return out.join("\n");
}

fetch("data/inventory.csv").then((r) => r.text()).then((t) => renderInventory(parseCsv(t)))
  .catch(() => { document.getElementById("stats").textContent = "The inventory file could not be loaded."; });

fetch("RUNBOOK.md").then((r) => r.text()).then((t) => { document.getElementById("runbook-body").innerHTML = renderMarkdown(t); })
  .catch(() => { document.getElementById("runbook-body").textContent = "The runbook could not be loaded. Read it in RUNBOOK.md on GitHub."; });
