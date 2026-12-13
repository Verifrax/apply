/* apply.verifrax.net: what only this host can check about itself. */
import { createHash } from "node:crypto";

export async function check({ page, ok, at, base }) {
  const layers = await page.evaluate(() => [...document.querySelectorAll("#layer option")].map((o) => o.value));
  ok(`${at}: the paid layers offered are the five the signed snapshot names`, layers.length === 5 && layers.includes("authority-governance") && layers.includes("artifact-certification"), layers.join(", "));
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
  ok(`${at}: a complete request is prepared for the chosen layer, and the page says plainly that it was not sent`, seen.word === "PREPARED, NOT SENT" && seen.report.prepared && seen.report.sent === false && seen.report.layer === "ci-governance" && /nothing has left your device/.test(seen.text));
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
  ok(`${at}: a layer named in the address is the one already chosen`, await page.evaluate(() => document.getElementById("layer").value === "artifact-certification" && document.getElementById("layer-outcome").textContent.length > 20));
  const tracks = await page.evaluate(() => [...document.querySelectorAll(".register-item b")].map((b) => b.textContent));
  ok(`${at}: the six work tracks of this repository are listed`, tracks.length === 6 && tracks.includes("verifier-engineering"), tracks.join(", "));
}
