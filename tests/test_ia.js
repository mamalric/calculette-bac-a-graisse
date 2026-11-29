// Tests du pilotage par une IA : node tests/test_ia.js
// Module des outils (src/api_ia.js), description publiée (b27-outil.json) et serveur MCP
// (src/mcp_serveur.js) piloté comme le ferait un client : ancienne poignée de main initialize,
// puis MCP 2026-07-28 sans état ; WebMCP sur un navigateur simulé. Repris des Calculettes Eau froide.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const IA = require("../src/api_ia.js");
const E = require("../src/en1825.js");
let n = 0;
async function test(nom, f) { await f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);
const NOMS = ["bac_graisse_catalogue", "bac_graisse_exemple", "bac_graisse_calculer"];

// Client MCP minimal : un message JSON par ligne, réponse retrouvée par son id.
function client() {
  const p = spawn(process.execPath, [path.join(__dirname, "..", "src", "mcp_serveur.js")], { stdio: ["pipe", "pipe", "pipe"] });
  let tampon = "", id = 0;
  const attente = {}, recus = [];
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", d => {
    tampon += d; let i;
    while ((i = tampon.indexOf("\n")) >= 0) {
      const m = JSON.parse(tampon.slice(0, i)); tampon = tampon.slice(i + 1); recus.push(m);
      if (attente[m.id]) { attente[m.id](m); delete attente[m.id]; }
    }
  });
  return {
    demander: (method, params) => new Promise(ok => { const k = ++id; attente[k] = ok; p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: k, method, ...(params ? { params } : {}) }) + "\n"); }),
    notifier: method => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n"),
    fermer: () => new Promise(ok => { p.on("exit", code => ok({ code, recus })); p.stdin.end(); })
  };
}
const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" } };

(async () => {
  await test("exemple : TN 7, comme les exemples 1 et 6 de l'annexe C", () => {
    const r = IA.calculer(IA.exemple()).resume;
    assert.strictEqual(r.conforme, true);
    assert.strictEqual(r.tn_retenue.tn, 7);
    proche(r.debit.qs_ls, 4.167, 0.0005);
    proche(r.debit.par_methode.appareils, 3.666, 0.0005);
    assert.strictEqual(r.debourbeur_min_l, 700);
    assert.strictEqual(r.dn_min_entree_sortie, 125);
    assert.deepStrictEqual(r.completions, [], "l'exemple est complet");
  });
  await test("projet minimal : valeurs par défaut signalées, rien d'inventé", () => {
    const r = IA.calculer({ etablissement: { type: "restaurant", repas: 400, heures: 15.5 } }).resume;
    assert.strictEqual(r.tn_retenue.tn, 4, "exemple 8 de l'annexe C recalculé");
    assert.ok(r.completions.some(c => /detergents = oui/.test(c)));
    assert.ok(r.completions.some(c => /chaud = false/.test(c)));
    const h = IA.calculer({ etablissement: { type: "hopital", repas: 930, heures: 12 } }).resume;
    assert.strictEqual(h.facteurs.fr, 1.5); assert.strictEqual(h.tn_retenue.tn, 10);
    assert.ok(h.completions.some(c => /special/.test(c)));
  });
  await test("entrées invalides : erreurs lisibles avec les valeurs admises", () => {
    let r = IA.calculer({ etablissement: { type: "brasserie", repas: 100, heures: 8 } }).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.erreurs.some(e => /brasserie/.test(e) && /restaurant/.test(e)));
    r = IA.calculer({ appareils: { lignes: [{ m: 42, n: 1 }] } }).resume;
    assert.ok(r.erreurs.some(e => /m = 42/.test(e)));
    r = IA.calculer({ etablissement: { type: "restaurant", repas: 100 } }).resume;
    assert.ok(r.erreurs.some(e => /Durée/.test(e)));
    r = IA.calculer(null).resume;
    assert.ok(r.erreurs.length);
  });
  await test("contrôle d'une offre : non conforme, alerte citée", () => {
    const r = IA.calculer({ etablissement: { type: "cantine", repas: 1200, heures: 8 }, controle: { tnProposee: 4, debourbeurPropose: 400 } }).resume;
    assert.strictEqual(r.conforme, false);
    assert.strictEqual(r.controle.conforme, false);
    assert.ok(r.alertes.some(a => a.niveau === "haute" && /§ 6\.1/.test(a.ref)));
  });
  await test("séparateurs en parallèle : volumes dits par séparateur, offre accordée au pluriel", () => {
    // Qs 30 l/s × fr 1,3 = 39 : 2 séparateurs de TN 20, débourbeur de 2 000 l chacun
    const r = IA.calculer({ mesure: { qs: 30 }, controle: { tnProposee: 15, nombreProposes: 2, debourbeurPropose: 1000 } }).resume;
    assert.strictEqual(r.tn_retenue.nombre, 2);
    assert.ok(/débourbeur d'au moins 2.000 l par séparateur/.test(r.verdict), r.verdict);
    assert.ok(/chacun des 2 séparateurs/.test(r.note_volumes), r.note_volumes);
    assert.ok(r.controle.texte.startsWith("2 × TN 15 proposés : insuffisants"), r.controle.texte);
    assert.ok(r.alertes.some(a => /Débourbeur proposé de 1.000 l par séparateur, moins que les 1.500 l demandés pour chaque séparateur de TN 15/.test(a.texte)));
    const s = IA.calculer({ mesure: { qs: 30 }, controle: { tnProposee: 20, nombreProposes: 2 } }).resume;
    assert.ok(s.controle.texte.startsWith("2 × TN 20 proposés : conformes"), s.controle.texte);
    assert.strictEqual(IA.calculer(IA.exemple()).resume.note_volumes, undefined);
  });
  await test("schémas : noms préfixés, entrées décrites, exemple aux valeurs admises", () => {
    for (const o of IA.description().outils) assert.ok(/^bac_graisse_[a-z_]+$/.test(o.name) && o.description && o.inputSchema.type === "object", o.name);
    const s = IA.schemaProjet();
    assert.ok(s.properties.etablissement.properties.type.enum.includes(IA.exemple().etablissement.type));
    for (const l of IA.exemple().appareils.lignes) assert.ok(E.EQUIPEMENTS.some(e => e.m === l.m));
  });
  await test("b27-outil.json à jour (node src/mcp_serveur.js --description > b27-outil.json)", () => {
    const publie = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "b27-outil.json"), "utf8"));
    assert.deepStrictEqual(publie, JSON.parse(JSON.stringify(IA.description())));
  });
  await test("serveur MCP, ancienne poignée de main (clients 2025-11-25)", async () => {
    const c = client();
    const ini = await c.demander("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.strictEqual(ini.result.protocolVersion, "2025-11-25");
    assert.ok(ini.result.capabilities.tools && ini.result.serverInfo.name === "calculette-bac-a-graisse" && ini.result.instructions);
    c.notifier("notifications/initialized");
    const l = await c.demander("tools/list");
    assert.deepStrictEqual(l.result.tools.map(t => t.name), NOMS);
    assert.ok(l.result.tools.every(t => t.annotations.readOnlyHint === true && !("lieu" in t)));
    const ex = await c.demander("tools/call", { name: "bac_graisse_exemple", arguments: {} });
    const r = await c.demander("tools/call", { name: "bac_graisse_calculer", arguments: { projet: ex.result.structuredContent } });
    assert.strictEqual(r.result.isError, false);
    assert.deepStrictEqual(JSON.parse(r.result.content[0].text), r.result.structuredContent, "texte = JSON du contenu structuré");
    assert.strictEqual(r.result.structuredContent.tn_retenue.tn, 7);
    const inconnu = await c.demander("tools/call", { name: "bac_graisse_inconnu", arguments: {} });
    assert.strictEqual(inconnu.error.code, -32602);
    const methode = await c.demander("resources/list");
    assert.strictEqual(methode.error.code, -32601);
    const fin = await c.fermer();
    assert.strictEqual(fin.code, 0, "fin propre à la fermeture de stdin");
    assert.ok(!fin.recus.some(m => m.id === undefined), "aucune réponse à une notification");
  });
  await test("serveur MCP 2026-07-28 : server/discover, _meta à chaque requête", async () => {
    const c = client();
    const d = await c.demander("server/discover", {});
    assert.deepStrictEqual(d.result.supportedVersions, ["2026-07-28"]);
    assert.strictEqual(d.result.resultType, "complete");
    assert.ok(d.result._meta["io.modelcontextprotocol/serverInfo"].name === "calculette-bac-a-graisse");
    const l = await c.demander("tools/list", { _meta: META });
    assert.strictEqual(l.result.resultType, "complete");
    assert.strictEqual(l.result.tools.length, 3);
    const r = await c.demander("tools/call", { name: "bac_graisse_calculer", arguments: { projet: { etablissement: { type: "hopital", repas: 930, heures: 12 } } }, _meta: META });
    assert.strictEqual(r.result.resultType, "complete");
    assert.strictEqual(r.result.structuredContent.tn_retenue.tn, 10);
    const v = await c.demander("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2099-01-01" } });
    assert.strictEqual(v.error.code, -32022);
    await c.fermer();
  });
  await test("WebMCP : outils déclarés par registerTool et exécutés comme window.B27", async () => {
    const declares = [];
    global.document = { modelContext: { registerTool: o => { declares.push(o); } } };
    const stock = {};
    global.localStorage = { getItem: k => (k in stock ? stock[k] : null), setItem: (k, v) => { stock[k] = String(v); } };
    let projet = IA.projetVide(), resultat = E.calculer(projet);
    const page = { cle: "essai", projet: () => projet, resultat: () => resultat, pret: () => !!(resultat && resultat.calcule),
      installer: p => { projet = p; resultat = E.calculer(p); }, affaire: () => {}, note: () => { throw new Error("pas de note hors navigateur"); } };
    const B27 = IA.brancherPage(page);
    try {
      assert.deepStrictEqual(declares.map(o => o.name), [...NOMS, "bac_graisse_lire", "bac_graisse_charger", "bac_graisse_restaurer", "bac_graisse_note"]);
      assert.strictEqual(B27.webmcp, 7);
      assert.strictEqual(declares.find(o => o.name === "bac_graisse_charger").annotations.readOnlyHint, false);
      const ch = await declares.find(o => o.name === "bac_graisse_charger").execute({ projet: IA.exemple() });
      assert.strictEqual(ch.ok, true);
      assert.strictEqual(ch.resume.tn_retenue.tn, 7);
      assert.ok(JSON.parse(stock.essai_avant_ia).etablissement, "projet remplacé gardé");
      const re = await B27.appeler("bac_graisse_restaurer", {});
      assert.strictEqual(re.ok, true); assert.strictEqual(projet.etablissement.repas, null, "projet d'avant remis");
      const no = await B27.appeler("bac_graisse_note", {});
      assert.strictEqual(no.ok, false, "pas de note sans calcul");
      assert.strictEqual(B27.charger(IA.exemple()).ok, true, "raccourci : projet donné directement");
      assert.strictEqual(B27.charger({ projet: IA.exemple() }).ok, true, "raccourci : forme de l'outil acceptée");
      await assert.rejects(B27.appeler("eau_froide_cvc_calculer", {}), /inconnu ici/);
    } finally { delete global.document; delete global.localStorage; }
  });
  console.log(`${n} tests passés`);
})().catch(e => { console.error(e); process.exit(1); });
