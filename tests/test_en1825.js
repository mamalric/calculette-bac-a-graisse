/* Tests du moteur NF EN 1825-2 : les dix exemples de l'annexe C (informative), recalculés.
   Lancer : node tests/test_en1825.js
   Deux exemples de la norme contiennent des erreurs de calcul, relevées le 2026-11-29 :
   - exemple 2 (tableau C.2) : la sauteuse basculante porte Z = 0,20 mais n q Z = 0,45 (Z(1) = 0,45 est juste) ;
     les points de puisage DN 25 donnent 1,50 alors que 2 × 1,7 × 0,31 = 1,05 ; somme imprimée 8,33, somme des
     lignes 8,27, recalcul 7,82. La taille finale reste TN 15 ;
   - exemple 8 : Qs imprimé 3,43 l/s, alors que 20 000 × 8,5 / (3 600 × 15,5) = 3,05 l/s ; la taille calculée
     vaut 3,96 et non 4,46, d'où TN 4 et non TN 7.
   Le moteur applique les formules de la norme ; les tests portent les valeurs recalculées. */
"use strict";
const assert = require("assert");
const E = require("../src/en1825.js");

let ok = 0, ko = 0;
function test(nom, f) {
  try { f(); ok++; console.log("ok   " + nom); }
  catch (e) { ko++; console.log("ÉCHEC " + nom + "\n     " + e.message); }
}
const proche = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} au lieu de ${b} (tolérance ${tol})`);

const app = (lignes, cond, extra) => E.calculer(Object.assign({ appareils: { actif: true, lignes: lignes.map(([m, n]) => ({ m, n })) }, conditions: cond }, extra || {}));
const etab = (e, cond) => E.calculer({ etablissement: Object.assign({ actif: true }, e), conditions: cond });
const D13 = { detergents: "oui" };

test("Z(n) des tableaux A.1 et A.2", () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 9].map(n => E.zDe(E.Z_COURANT, n)), [0, 0.45, 0.31, 0.25, 0.21, 0.2, 0.2]);
  assert.deepStrictEqual([1, 2, 3, 4, 5, 8].map(n => E.zDe(E.Z_LAVE_VAISSELLE, n)), [0.6, 0.5, 0.4, 0.34, 0.3, 0.3]);
});

test("tailles retenues et DN minimaux (NF EN 1825-1, § 4 et tableau 1)", () => {
  assert.deepStrictEqual([0.4, 1, 1.01, 2.56, 4, 4.77, 12.5, 25].map(E.tailleSuperieure), [1, 1, 2, 4, 4, 7, 15, 25]);
  assert.deepStrictEqual([1, 4, 7, 10, 15, 25].map(E.dnMin), [100, 100, 125, 150, 200, 200]);
});

test("exemple 1 : cuisine de cantine, équipements -> TN 7, débourbeur 700 l", () => {
  const r = app([[1, 2], [2, 1], [5, 2], [9, 1], [10, 1]], D13);
  proche(r.qs, 3.67, 0.005, "Qs");
  proche(r.tnCalc, 4.77, 0.005, "TN calculée");
  assert.strictEqual(r.retenu.tn, 7);
  assert.strictEqual(r.volumes.debourbeur_l, 700);
});

test("exemple 2 : cuisine d'hôpital, équipements (erreurs de la norme) -> TN 15", () => {
  const r = app([[2, 6], [5, 3], [6, 5], [9, 1], [10, 1], [16, 2], [17, 2]], { detergents: "special" });
  proche(r.qs, 7.824, 0.001, "Qs recalculé");
  assert.strictEqual(r.facteurs.fr, 1.5);
  assert.strictEqual(r.retenu.tn, 15);
  assert.strictEqual(r.volumes.debourbeur_l, 1500);
});

test("exemple 3 : cuisine d'hôtel restaurant, équipements -> TN 15", () => {
  const r = app([[1, 2], [2, 1], [5, 5], [6, 11], [9, 2], [12, 2]], D13);
  proche(r.qs, 8.86, 0.005, "Qs");
  proche(r.tnCalc, 11.52, 0.005, "TN calculée");
  assert.strictEqual(r.retenu.tn, 15);
});

test("exemple 4 : cuisine de restaurant, équipements -> TN 4, débourbeur 400 l", () => {
  const r = app([[5, 3], [9, 1], [11, 1]], D13);
  proche(r.qs, 1.845, 0.0005, "Qs");
  assert.strictEqual(r.retenu.tn, 4);
  assert.strictEqual(r.volumes.debourbeur_l, 400);
});

test("exemple 5 : préparation de viande, eau chaude, un point de puisage -> TN 4, débourbeur 800 l", () => {
  const r = app([[1, 1], [2, 1], [5, 2], [16, 1]], { chaud: true, detergents: "oui", debourbeurRenforce: true });
  proche(r.qs, 2.296, 0.0005, "Qs");
  proche(r.tnCalc, 3.88, 0.005, "TN calculée");
  assert.strictEqual(r.retenu.tn, 4);
  assert.strictEqual(r.volumes.debourbeur_l, 800);
  assert.ok(r.alertes.some(a => /seul point de puisage/.test(a.texte)), "note sur le point de puisage unique");
});

test("exemple 6 : restaurant d'entreprise, 1 200 repas en 8 h -> TN 7", () => {
  const r = etab({ type: "cantine", repas: 1200, heures: 8 }, D13);
  proche(r.qs, 4.1667, 0.0005, "Qs");
  proche(r.tnCalc, 5.42, 0.005, "TN calculée");
  assert.strictEqual(r.retenu.tn, 7);
});

test("exemple 7 : hôtel-restaurant, 600 repas en 20 h -> TN 7", () => {
  const r = etab({ type: "hotel", repas: 600, heures: 20 }, D13);
  proche(r.qs, 4.1667, 0.0005, "Qs");
  assert.strictEqual(r.retenu.tn, 7);
});

test("exemple 8 : restaurant, 400 repas en 15,5 h (erreur de la norme) -> TN 4", () => {
  const r = etab({ type: "restaurant", repas: 400, heures: 15.5 }, D13);
  proche(r.qs, 3.0466, 0.0005, "Qs recalculé");
  proche(r.tnCalc, 3.96, 0.005, "TN calculée");
  assert.strictEqual(r.retenu.tn, 4);
});

test("exemple 9 : hôpital, 930 repas en 12 h, cas spécial -> TN 10, débourbeur 1 000 l", () => {
  const r = etab({ type: "hopital", repas: 930, heures: 12 }, { detergents: "special" });
  proche(r.qs, 5.597, 0.0005, "Qs");
  proche(r.tnCalc, 8.40, 0.005, "TN calculée");
  assert.strictEqual(r.retenu.tn, 10);
  assert.strictEqual(r.volumes.debourbeur_l, 1000);
});

test("exemple 10 : préparation de viande, 8 GV par semaine, 10 h -> TN 4, débourbeur 800 l", () => {
  const r = etab({ type: "viande", gvSemaine: 8, joursSemaine: 5, heures: 10 }, D13);
  const m = r.methodes.etablissement;
  assert.strictEqual(m.detail.classe, "moyenne");
  assert.strictEqual(m.detail.mp, 160);
  assert.strictEqual(m.V, 2400);
  proche(r.qs, 2.3333, 0.0005, "Qs");
  assert.strictEqual(r.retenu.tn, 4);
  assert.strictEqual(r.volumes.debourbeur_l, 800);
});

test("deux méthodes : le plus fort des débits est retenu (§ 6.2.1)", () => {
  const r = E.calculer({ etablissement: { actif: true, type: "cantine", repas: 1200, heures: 8 }, appareils: { actif: true, lignes: [{ m: 1, n: 2 }, { m: 2, n: 1 }, { m: 5, n: 2 }, { m: 9, n: 1 }, { m: 10, n: 1 }] }, conditions: D13 });
  assert.strictEqual(r.qsMethode, "etablissement");
  proche(r.qs, 4.1667, 0.0005);
  assert.strictEqual(r.qsCandidats.length, 2);
});

test("au-delà de TN 25 : séparateurs en parallèle (§ 5)", () => {
  const r = E.calculer({ mesure: { actif: true, qs: 24 }, conditions: D13 });
  proche(r.tnCalc, 31.2, 0.001);
  assert.deepStrictEqual([r.retenu.nombre, r.retenu.tn], [2, 20]);
});

test("taille imposée par la collectivité et contrôle d'une offre (VISA)", () => {
  const base = { etablissement: { actif: true, type: "restaurant", repas: 200, heures: 12 }, conditions: D13 };
  let r = E.calculer(Object.assign({}, base, { controle: { tnImposee: 7 } }));
  assert.strictEqual(r.retenu.tn, 7);
  assert.strictEqual(r.retenu.origine, "collectivite");
  r = E.calculer(Object.assign({}, base, { controle: { tnProposee: 2, debourbeurPropose: 150 } }));
  assert.strictEqual(r.controle.conforme, false);
  assert.strictEqual(r.controle.debourbeurConforme, false);
  r = E.calculer(Object.assign({}, base, { controle: { tnProposee: 3 } }));
  assert.strictEqual(r.controle.conforme, true);
  assert.strictEqual(r.controle.recommandee, false);
  assert.ok(r.controle.texte.startsWith("TN 3 proposée : conforme"), r.controle.texte);
  r = E.calculer(Object.assign({}, base, { controle: { tnProposee: 1, nombreProposes: 2 } }));
  assert.ok(r.controle.texte.startsWith("2 × TN 1 proposés : insuffisants"), r.controle.texte);
});

test("installation : dénivelé à 2 %, longueur de stabilisation, évent à plus de 10 m", () => {
  const r = E.calculer({ mesure: { actif: true, qs: 2 }, conditions: D13, installation: { longueurAmenee: 12, distanceEvent: 14 } });
  proche(r.installation.denivele_m, 0.24, 1e-9);
  assert.strictEqual(r.installation.dnAmenee, 100);
  proche(r.installation.stabilisation_m, 1.0, 1e-9);
  assert.strictEqual(r.installation.eventSupplementaire, true);
});

test("erreurs de saisie", () => {
  let r = E.calculer({});
  assert.ok(r.erreurs.length && !r.calcule);
  r = etab({ type: "restaurant", repas: 200 }, D13);
  assert.ok(r.erreurs.some(x => /Durée/.test(x)));
  r = etab({ type: "viande", gvSemaine: 60, heures: 8 }, D13);
  assert.ok(r.alertes.some(a => /§ 6.3/.test(a.ref)));
});

console.log(`\n${ok} réussis, ${ko} en échec`);
process.exit(ko ? 1 : 0);
