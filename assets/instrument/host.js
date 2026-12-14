/*
 * apply.verifrax.net: what this host does.
 *
 * It takes requests in. A visitor says what they want (a pilot, one paid layer, or the full system) and what
 * they need; the page prepares that request as one structured object with its own fingerprint, on the
 * visitor's device. The paid layers are the ones the signed snapshot names. The pilot and the full system
 * come from the one offer every surface repeats, which names no amount of money: a price is given in a
 * written proposal. A link from another host may say which host and layer the visitor came from; that is
 * read from the address on the device and shown in the request before the visitor sends it.
 * It also lists the work tracks this repository publishes for people who want to contribute.
 *
 * It is intake only. It does not publish proof, verify truth, issue authority or execute anything.
 * A private intake is not running on this host yet, and the page says so: a prepared request leaves the
 * visitor's device only when the visitor sends it, by email, from their own mail program.
 */
import { start } from "../system/system.js";

const R = "assets/instrument/records/tasks/";
const TRACKS = ["protocol-review", "security-adversarial-review", "verifier-engineering", "surface-frontend", "enterprise-compliance", "documentation-systems"];
const SCHEMA = "verifrax.layer-request.v2";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/* Where a request is sent: the address www.verifrax.net publishes for demo requests, in www.verifrax.net/next/verifrax.json. */
const CONTACT = "contact@verifrax.net";
/* Mail programs cut long addresses. A long need is shortened in the mail and stays whole in the request itself. */
const MAIL_LIMIT = 1800;
const SHORTENED = " [shortened here; the downloaded request holds all of it]";

function mailHref(request, fingerprint) {
  const body = (need) => [
    "VERIFRAX request",
    "",
    `Asks for: ${request.asks.name} (${request.asks.id})`,
    request.about ? `About: ${request.about.name} (${request.about.id})` : null,
    request.came_from ? `Came from: ${request.came_from}` : null,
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
  const subject = `VERIFRAX request: ${request.asks.name} [${fingerprint.slice(0, 12)}]`;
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
      /* What can be asked for: the pilot first, then each paid layer of the signed snapshot, then all of them together. */
      const offer = snapshot.offer || null;
      const plain = new Map(((offer && offer.layers) || []).map((l) => [l.id, l.plain]));
      const choices = [
        ...(offer && offer.pilot ? [{ kind: "pilot", id: offer.pilot.id, name: offer.pilot.name, says: offer.pilot.summary }] : []),
        ...products.map((p) => ({ kind: "layer", id: p.id, name: p.name, says: [plain.get(p.id), p.buyer_outcome].filter(Boolean).join(" ") })),
        ...(offer && offer.full_system ? [{ kind: "full-system", id: offer.full_system.id, name: offer.full_system.name, says: offer.full_system.summary }] : [])
      ];
      const hosts = snapshot.manifest ? (snapshot.manifest.hosts || []).map((x) => x.host) : [];
      const layer = h("select", { id: "layer" }, ...choices.map((c) => h("option", { value: c.id, "data-kind": c.kind }, c.name)));
      const outcome = h("p", { class: "fine", id: "layer-outcome" });
      const context = h("p", { class: "fine", id: "layer-context", hidden: true });
      const came = { about: null, from: null };
      const describe = () => { outcome.textContent = (choices.find((c) => c.id === layer.value) || {}).says || ""; };
      /* The address may name what is asked for, the layer a pilot is about, and the host the visitor came from. */
      const fromAddress = () => {
        const part = (name) => { const m = new RegExp(`[#&]${name}=([a-z0-9.-]+)`).exec(location.hash); return m ? m[1] : null; };
        const asked = part("demo");
        if (asked && choices.some((c) => c.id === asked)) layer.value = asked;
        const about = products.find((p) => p.id === part("layer")) || null;
        const from = part("from");
        came.about = about ? { id: about.id, name: about.name } : null;
        came.from = from && from !== "apply.verifrax.net" && hosts.includes(from) ? from : null;
        const said = [came.about ? `About: ${came.about.name}.` : null, came.from ? `You came from ${came.from}.` : null].filter(Boolean);
        context.textContent = said.length ? `${said.join(" ")} Both go into the request, where you can see them before you send it.` : "";
        context.hidden = !said.length;
        describe();
      };
      layer.addEventListener("change", describe);
      window.addEventListener("hashchange", fromAddress);
      fromAddress();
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
        const product = choices.find((c) => c.id === layer.value);
        const request = {
          schema: SCHEMA,
          asks: { kind: product.kind, id: product.id, name: product.name },
          ...(came.about && product.kind !== "layer" ? { about: came.about } : {}),
          ...(came.from ? { came_from: came.from } : {}),
          from: { organisation: value.organisation, ...(value.person ? { name: value.person } : {}), ...(value.email ? { email: value.email } : {}) },
          need: value.need,
          prepared_at: new Date().toISOString()
        };
        const fingerprint = await Proof.sha256Hex(Proof.utf8(Proof.canonical(request)));
        const text = JSON.stringify(request, null, 2) + "\n";
        ui.setResult([
          ui.verdict({ kicker: product.name, word: "PREPARED, NOT SENT", tone: "self", line: "So far nothing has left your device. The request is sent only when you send it, by email, from your own mail program." }),
          ui.facts([["Asks for", product.name], ...(request.about ? [["About", request.about.name]] : []), ...(request.came_from ? [["Came from", request.came_from]] : []), ["From", value.organisation], ["Answer to", [value.person, value.email].filter(Boolean).join(", ")], ["Fingerprint", h("span", { class: "mono", id: "fact-sha256" }, fingerprint)]]),
          h("div", { class: "actions" }, ui.link("Send by email", mailHref(request, fingerprint), { primary: true, small: true, id: "send-request" }),
            ui.copyButton("Copy the request", () => text, "copy-request"),
            ui.button("Download", () => ui.download(`verifrax-request-${product.id}.json`, text), { small: true, id: "download-request" })),
          ui.note(`Sending opens your mail program with the request written out, addressed to ${CONTACT}. Nothing is sent until you send that mail.`),
          ui.code(request),
          ui.note("The fingerprint is the SHA-256 of the request in canonical JSON. Anyone holding the request can recompute it."),
          offer && offer.prices ? ui.note(offer.prices) : null
        ], { prepared: true, sent: false, send_to: CONTACT, asks: product.id, kind: product.kind, layer: product.id, fingerprint, request });
      }
      controls.append(h("div", { class: "field" }, h("label", { for: "layer" }, "What you are asking for"), layer), outcome, context, organisation.el, person.el, email.el, need.el,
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
