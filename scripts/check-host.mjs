/* apply.verifrax.net: what only this host can check about itself. */
import { createHash } from "node:crypto";

export async function check({ page, ok, at, base }) {
  const choices = await page.evaluate(() => [...document.querySelectorAll("#layer option")].map((o) => [o.dataset.kind, o.value]));
  const layers = choices.filter((c) => c[0] === "layer").map((c) => c[1]);
  ok(`${at}: the paid layers offered are the five the signed snapshot names`, layers.length === 5 && layers.includes("authority-governance") && layers.includes("artifact-certification"), layers.join(", "));
  ok(`${at}: a pilot comes first and the full system last, as the one offer names them`, choices.length === 7 && choices[0][0] === "pilot" && choices[0][1] === "pilot" && choices[6][0] === "full-system" && choices[6][1] === "full-system", JSON.stringify(choices));
  await page.click("#prepare");
  ok(`${at}: a request with nobody asking and nothing needed is not prepared`, await page.evaluate(() => window.verifrax.result() === null && /Say who is asking/.test(document.getElementById("instrument-error").textContent)));
  await page.selectOption("#layer", "ci-governance");
  await page.fill("#organisation", "Example Works");
  await page.fill("#email", "not-an-address");
  await page.fill("#need", "Gate every merge on the governed rules.");
  await page.click("#prepare");
  ok(`${at}: an address that is not an address is refused before anything is prepared`, await page.evaluate(() => window.verifrax.result() === null && /does not look like an email/.test(document.getElementById("instrument-error").textContent)));
  await page.fill("#email", "ops@example.org");
  await page.click("#prepare");
  await page.waitForFunction(() => window.verifrax.result() !== null, null, { timeout: 15000 });
  const seen = await page.evaluate(() => ({ report: window.verifrax.result(), word: document.querySelector("#result .verdict-word").textContent, text: document.getElementById("result").textContent }));
  ok(`${at}: a complete request is prepared for the chosen layer, and the page says plainly that it was not sent`, seen.word === "PREPARED, NOT SENT" && seen.report.prepared && seen.report.sent === false && seen.report.layer === "ci-governance" && seen.report.kind === "layer" && seen.report.request.asks.id === "ci-governance" && /nothing has left your device/.test(seen.text));
  ok(`${at}: the request names no amount of money, and says where a price comes from`, !/[€$£¥]|\b(EUR|USD|GBP|CHF)\b/.test(seen.text) && /written proposal/.test(seen.text));
  ok(`${at}: the intake does not offer its own visitor a pilot under the request`, await page.evaluate(() => !document.getElementById("next-step")));
  const mail = await page.evaluate(() => document.getElementById("send-request").getAttribute("href"));
  const sent = new URL(mail);
  const body = sent.searchParams.get("body") || "";
  ok(`${at}: the request can be sent by email to the published address, with its layer and its fingerprint`, sent.protocol === "mailto:" && sent.pathname === "contact@verifrax.net" && seen.report.send_to === "contact@verifrax.net"
    && (sent.searchParams.get("subject") || "").includes("CI Governance Layer") && (sent.searchParams.get("subject") || "").includes(seen.report.fingerprint.slice(0, 12))
    && body.includes("Organisation: Example Works") && body.includes("Answer to: ops@example.org") && body.includes("Gate every merge on the governed rules.") && body.includes(`Fingerprint: ${seen.report.fingerprint}`), mail.slice(0, 90));
  await page.fill("#need", "Gate every merge on the governed rules. ".repeat(90).trim());
  await page.click("#prepare");
  await page.waitForFunction(() => (window.verifrax.result() || { request: { need: "" } }).request.need.length > 3000, null, { timeout: 15000 });
  const long = await page.evaluate(() => ({ href: document.getElementById("send-request").getAttribute("href"), need: window.verifrax.result().request.need }));
  ok(`${at}: a long need is shortened in the mail and stays whole in the request`, long.href.length <= 1800 && long.need.length > 3000 && decodeURIComponent(long.href).includes("[shortened here; the downloaded request holds all of it]"), `${long.href.length} characters`);
  const canonical = (value) => Array.isArray(value) ? `[${value.map(canonical).join(",")}]` : value && typeof value === "object" ? `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}` : JSON.stringify(value);
  ok(`${at}: the fingerprint is the SHA-256 of the request in canonical JSON, recomputed outside the page`, createHash("sha256").update(canonical(seen.report.request)).digest("hex") === seen.report.fingerprint, seen.report.fingerprint);
  await page.goto(`${base}/#demo=artifact-certification`, { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true", null, { timeout: 90000 });
  ok(`${at}: a layer named in the address is the one already chosen`, await page.evaluate(() => document.getElementById("layer").value === "artifact-certification" && document.getElementById("layer-outcome").textContent.length > 20 && document.getElementById("layer-context").hidden));
  const arrive = async (hash) => {
    await page.goto(`${base}/#${hash}`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.documentElement.dataset.ready === "true", null, { timeout: 90000 });
  };
  await arrive("demo=pilot&layer=deterministic-workflow&from=corpiform.verifrax.net");
  const context = await page.evaluate(() => ({ value: document.getElementById("layer").value, hidden: document.getElementById("layer-context").hidden, text: document.getElementById("layer-context").textContent }));
  ok(`${at}: a link from another host chooses the pilot and says which layer and host it is about, before anything is prepared`,
    context.value === "pilot" && !context.hidden && context.text.includes("Deterministic Workflow Infrastructure") && context.text.includes("corpiform.verifrax.net"), JSON.stringify(context));
  await page.fill("#organisation", "Example Works");
  await page.fill("#need", "Prove what our release agent ran.");
  await page.click("#prepare");
  await page.waitForFunction(() => window.verifrax.result() !== null, null, { timeout: 15000 });
  const pilot = await page.evaluate(() => ({ request: window.verifrax.result().request, body: new URL(document.getElementById("send-request").getAttribute("href")).searchParams.get("body") || "" }));
  ok(`${at}: the pilot request carries what it is about and where the visitor came from, in the request and in the mail`,
    pilot.request.schema === "verifrax.layer-request.v2" && pilot.request.asks.kind === "pilot" && pilot.request.about.id === "deterministic-workflow" && pilot.request.came_from === "corpiform.verifrax.net"
    && pilot.body.includes("Asks for: Pilot (pilot)") && pilot.body.includes("About: Deterministic Workflow Infrastructure") && pilot.body.includes("Came from: corpiform.verifrax.net"), JSON.stringify(pilot.request.asks));
  await arrive("demo=full-system&from=not-a-host.example");
  const whole = await page.evaluate(() => ({ value: document.getElementById("layer").value, hidden: document.getElementById("layer-context").hidden, says: document.getElementById("layer-outcome").textContent }));
  ok(`${at}: the full system can be asked for, and a host that is not part of the system is not taken as an origin`, whole.value === "full-system" && whole.hidden && whole.says.length > 10, JSON.stringify(whole));
  const tracks = await page.evaluate(() => [...document.querySelectorAll(".register-item b")].map((b) => b.textContent));
  ok(`${at}: the six work tracks of this repository are listed`, tracks.length === 6 && tracks.includes("verifier-engineering"), tracks.join(", "));
}
