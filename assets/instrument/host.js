/*
 * apply.verifrax.net: what this host does.
 *
 * It takes requests in. A visitor says which paid layer of the system they want and what they need; the
 * page prepares that request as one structured object with its own fingerprint, on the visitor's device.
 * It also lists the work tracks this repository publishes for people who want to contribute.
 *
 * It is intake only. It does not publish proof, verify truth, issue authority or execute anything.
 * A private intake is not running on this host yet, and the page says so: a prepared request leaves the
 * visitor's device only when the visitor sends it, by email, from their own mail program.
 */
import { start } from "../system/system.js";

const R = "assets/instrument/records/tasks/";
const TRACKS = ["protocol-review", "security-adversarial-review", "verifier-engineering", "surface-frontend", "enterprise-compliance", "documentation-systems"];
const SCHEMA = "verifrax.layer-request.v1";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/* Where a request is sent: the address www.verifrax.net publishes for demo requests, in www.verifrax.net/next/verifrax.json. */
const CONTACT = "contact@verifrax.net";
/* Mail programs cut long addresses. A long need is shortened in the mail and stays whole in the request itself. */
const MAIL_LIMIT = 1800;
const SHORTENED = " [shortened here; the downloaded request holds all of it]";

function mailHref(request, fingerprint) {
  const body = (need) => [
    "VERIFRAX layer request",
    "",
    `Layer: ${request.layer.name} (${request.layer.id})`,
    `Organisation: ${request.from.organisation}`,
    request.from.name ? `Name: ${request.from.name}` : null,
    request.from.email ? `Answer to: ${request.from.email}` : null,
    "",
    "Need:",
    need,
    "",
    `Prepared: ${request.prepared_at}`,
    `Fingerprint: ${fingerprint}`
  ].filter((line) => line !== null).join("\r\n");
  const subject = `VERIFRAX request: ${request.layer.name} [${fingerprint.slice(0, 12)}]`;
  const href = (need) => `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body(need))}`;
  let length = request.need.length;
  let need = request.need;
  while (href(need).length > MAIL_LIMIT && length > 80) {
    length = Math.floor(length * 0.8);
    need = request.need.slice(0, length).trimEnd() + SHORTENED;
  }
  return href(need);
}

start({
  name: "apply.verifrax.net",
  role: "apply",
  async instrument({ ui, Proof, controls, system }) {
    const { h } = ui;
    const tracks = await Promise.all(TRACKS.map(async (id) => (await ui.readJson(`${R}${id}.json`)).json));
    const snapshot = await system;
    const products = snapshot.manifest ? (snapshot.manifest.enterprise_products || []).filter((p) => p.paid_layer) : [];

    if (products.length) {
      const layer = h("select", { id: "layer" }, ...products.map((p) => h("option", { value: p.id }, p.name)));
      const asked = /[#&]demo=([a-z0-9-]+)/.exec(location.hash);
      if (asked && products.some((p) => p.id === asked[1])) layer.value = asked[1];
      const outcome = h("p", { class: "fine", id: "layer-outcome" });
      const describe = () => { outcome.textContent = (products.find((p) => p.id === layer.value) || {}).buyer_outcome || ""; };
      layer.addEventListener("change", describe);
      describe();
      const organisation = ui.field({ id: "organisation", label: "Organisation", placeholder: "Who is asking" });
      const person = ui.field({ id: "person", label: "Your name", placeholder: "Who to answer" });
      const email = ui.field({ id: "email", label: "Work email", placeholder: "name@organisation", type: "email" });
      const need = ui.field({ id: "need", label: "What you need", rows: 4, placeholder: "The decision, system or workflow this is for" });
      need.input.setAttribute("spellcheck", "true");

      async function prepare() {
        const value = { organisation: organisation.input.value.trim(), person: person.input.value.trim(), email: email.input.value.trim(), need: need.input.value.trim() };
        if (!value.organisation || !value.need) { ui.showError("Say who is asking and what is needed. The rest is optional."); return; }
        if (value.email && !EMAIL.test(value.email)) { ui.showError("That does not look like an email address. Leave it empty or correct it."); return; }
        if (value.need.length > 4000) { ui.showError("Keep what you need under 4000 characters."); return; }
        ui.showError("");
        const product = products.find((p) => p.id === layer.value);
        const request = {
          schema: SCHEMA,
          layer: { id: product.id, name: product.name },
          from: { organisation: value.organisation, ...(value.person ? { name: value.person } : {}), ...(value.email ? { email: value.email } : {}) },
          need: value.need,
          prepared_at: new Date().toISOString()
        };
        const fingerprint = await Proof.sha256Hex(Proof.utf8(Proof.canonical(request)));
        const text = JSON.stringify(request, null, 2) + "\n";
        ui.setResult([
          ui.verdict({ kicker: product.name, word: "PREPARED, NOT SENT", tone: "self", line: "So far nothing has left your device. The request is sent only when you send it, by email, from your own mail program." }),
          ui.facts([["Layer", product.name], ["From", value.organisation], ["Answer to", [value.person, value.email].filter(Boolean).join(", ")], ["Fingerprint", h("span", { class: "mono", id: "fact-sha256" }, fingerprint)]]),
          h("div", { class: "actions" }, ui.link("Send by email", mailHref(request, fingerprint), { primary: true, small: true, id: "send-request" }),
            ui.copyButton("Copy the request", () => text, "copy-request"),
            ui.button("Download", () => ui.download(`verifrax-request-${product.id}.json`, text), { small: true, id: "download-request" })),
          ui.note(`Sending opens your mail program with the request written out, addressed to ${CONTACT}. Nothing is sent until you send that mail.`),
          ui.code(request),
          ui.note("The fingerprint is the SHA-256 of the request in canonical JSON. Anyone holding the request can recompute it.")
        ], { prepared: true, sent: false, send_to: CONTACT, layer: product.id, fingerprint, request });
      }
      controls.append(h("div", { class: "field" }, h("label", { for: "layer" }, "Paid layer"), layer), outcome, organisation.el, person.el, email.el, need.el,
        ui.row(ui.button("Prepare the request", prepare, { primary: true, id: "prepare" })));
    } else {
      controls.append(ui.note("The paid layers are named by the signed snapshot, and that could not be read here. Nothing can be prepared."));
    }

    /* The work tracks this repository publishes, for people who want to contribute rather than buy. */
    const list = ui.register({
      id: "lookup", label: "Search the work tracks", records: tracks, placeholder: "Search the work tracks", limit: 6,
      title: (t) => t.title, summary: (t) => `Work track · ${t.time_limit_minutes} minutes · ${(t.evaluation_axes || []).join(", ")}`, text: (t) => JSON.stringify(t),
      onOpen: (t) => ui.setResult([
        ui.verdict({ kicker: "Work track", word: String(t.title).replace(/-/g, " ").toUpperCase(), tone: "none", line: `A task of at most ${t.time_limit_minutes} minutes, judged on ${(t.evaluation_axes || []).join(", ")}.` }),
        ui.facts([["Hand in", (t.required_fields || []).map((f) => f.replace(/_/g, " ")).join(", ")], ["Fails if", (t.fail_if || []).join("; ")]]),
        h("div", { class: "actions" }, ui.link("Open the task", "task/", { small: true, id: "open-task" })),
        ui.note("Track submissions go through the same intake, which is not running yet. The task page describes the work.")
      ], { track: t.track, time_limit_minutes: t.time_limit_minutes })
    });
    controls.append(h("div", { class: "field" }, h("label", { for: "lookup" }, "Or contribute: work tracks"), list.el));
  }
});
