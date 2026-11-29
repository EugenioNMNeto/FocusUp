import assert from "node:assert/strict";

const origin = process.env.SMOKE_ORIGIN ?? "http://127.0.0.1:3000";
const localPreview = process.argv.includes("--preview");

const preview = await fetch(`${origin}/preview`, { redirect: "manual" });
assert.equal(preview.status, localPreview ? 200 : 404, "preview must exist only in development");
if (localPreview) {
  const previewHtml = await preview.text();
  assert.match(previewHtml, /Prévia local/);
  assert.match(previewHtml, /Nenhum dado é salvo/);
  assert.doesNotMatch(previewHtml, /Conta conectada|Seu perfil está salvo/);
}

for (const route of ["/dashboard", "/configuracoes", "/ciclo", "/biblioteca", "/estudo", "/drive", "/roteiro"]) {
  const response = await fetch(`${origin}${route}`, { redirect: "manual" });
  assert.equal(response.status, 307, `${route}: anonymous access must redirect`);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, "/login");
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
}

const login = await fetch(`${origin}/login`);
const importer = await fetch(`${origin}/api/ai-importer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sample", limit: 10 }) });
assert.equal(importer.status, 401, "AI importer must require authenticated Bearer");
assert.match(importer.headers.get("cache-control") ?? "", /no-store/);
const connect = await fetch(`${origin}/api/drive/connect`, { method: "POST", redirect: "manual" });
assert.equal(connect.status, 303, "Drive authorization requires a logged-in account");
assert.equal(new URL(connect.headers.get("location"), origin).pathname, "/login");
const callback = await fetch(`${origin}/api/drive/callback?state=invalid&code=invalid`, { redirect: "manual" });
assert.ok([303, 503].includes(callback.status), "Invalid OAuth callback must fail safely");
assert.match(callback.headers.get("cache-control") ?? "", /no-store/);
assert.match(callback.headers.get("set-cookie") ?? "", /focusup_drive_oauth=;/);
assert.equal(callback.headers.get("referrer-policy"), "no-referrer");
assert.equal(login.status, 200);
const html = await login.text();
assert.match(html, /lang="pt-BR"/);
assert.match(html, /id="conteudo"/);
assert.match(html, /Bom ter você aqui/);
assert.match(login.headers.get("cache-control") ?? "", /no-store/);
assert.equal(login.headers.get("x-frame-options"), "DENY");

const home = await fetch(origin, { redirect: "manual" });
if (localPreview && home.status === 200) {
  // next dev may stream the public root redirect through the loading boundary.
  assert.match(await home.text(), /http-equiv="refresh" content="1;url=\/estudo"/);
} else {
  assert.equal(home.status, 307);
  assert.equal(new URL(home.headers.get("location"), origin).pathname, "/estudo");
}

const missing = await fetch(`${origin}/pagina-inexistente`);
assert.equal(missing.status, 404);
console.log(`PASS: ${localPreview ? "local preview" : "production preview blocked"}, anonymous routes, login, private cache, headers and 404`);
