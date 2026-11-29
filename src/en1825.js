/* Calculette Bac à graisse : moteur de calcul.
   Taille nominale d'un séparateur à graisses selon la NF EN 1825-2 (novembre 2002), § 6 et
   annexe A (normative), volumes et diamètres minimaux selon la NF EN 1825-1 (décembre 2004).
   Les valeurs sont relevées dans les textes (tableaux lus sur les pages du PDF le 2026-11-29),
   la source est rappelée sur chacune. Aucune dépendance, aucun accès au DOM : le même fichier
   sert à la page (window.EN1825) et à Node (require). */
(function (racine) {
  "use strict";

  const SOURCE = "NF EN 1825-2 (novembre 2002) et NF EN 1825-1 (décembre 2004)";

  // NF EN 1825-1, § 4 : tailles nominales recommandées ; d'autres sont admises.
  const TAILLES = [1, 2, 4, 7, 10, 15, 20, 25];

  // NF EN 1825-2, tableau 1 : facteur de température.
  const FT = { normal: 1.0, chaud: 1.3 };
  // NF EN 1825-2, § 6.2.3 : 1,0 pour les cuisines, abattoirs, viande et poisson ; 1,5 au-delà de 0,94 g/cm³ ;
  // une autre valeur peut être lue sur la figure 1 quand la graisse est bien connue.
  const FD = { cuisine: 1.0, dense: 1.5 };
  const MASSE_VOLUMIQUE_LIMITE = 0.94;
  // NF EN 1825-2, tableau 2 : détergents et agents de rinçage ; cas spéciaux (hôpitaux par exemple) : au moins 1,5.
  const FR = { jamais: 1.0, oui: 1.3, special: 1.5 };

  // NF EN 1825-2, tableaux A.1 et A.2 : facteur de fréquence Z(n) selon le nombre n d'éléments du même type
  // (n = 0, 1, 2, 3, 4, 5 et plus).
  const Z_COURANT = [0, 0.45, 0.31, 0.25, 0.21, 0.2];
  const Z_LAVE_VAISSELLE = [0, 0.6, 0.5, 0.4, 0.34, 0.3];

  // NF EN 1825-2, tableau A.1 (m = 1 à 14) et tableau A.2 (points de puisage, m = 15 à 17) : débit q en l/s.
  const EQUIPEMENTS = [
    { m: 1, groupe: "cuisson", nom: "Récipient à bouillir, orifice Ø 25 mm", q: 1 },
    { m: 2, groupe: "cuisson", nom: "Récipient à bouillir, orifice Ø 50 mm", q: 2 },
    { m: 3, groupe: "cuisson", nom: "Récipient basculant, orifice Ø 70 mm", q: 1 },
    { m: 4, groupe: "cuisson", nom: "Récipient basculant, orifice Ø 100 mm", q: 3 },
    { m: 10, groupe: "cuisson", nom: "Sauteuse basculante", q: 1 },
    { m: 11, groupe: "cuisson", nom: "Sauteuse fixe", q: 0.1 },
    { m: 5, groupe: "plonge", nom: "Bac de rinçage avec siphon, Ø 40 mm", q: 0.8 },
    { m: 6, groupe: "plonge", nom: "Bac de rinçage avec siphon, Ø 50 mm", q: 1.5 },
    { m: 7, groupe: "plonge", nom: "Bac de rinçage sans siphon, Ø 40 mm", q: 2.5 },
    { m: 8, groupe: "plonge", nom: "Bac de rinçage sans siphon, Ø 50 mm", q: 4 },
    { m: 9, groupe: "plonge", nom: "Lave-vaisselle", q: 2, lv: true },
    { m: 12, groupe: "nettoyage", nom: "Appareil de nettoyage sous pression ou à vapeur", q: 2 },
    { m: 13, groupe: "nettoyage", nom: "Grattoir", q: 1.5 },
    { m: 14, groupe: "nettoyage", nom: "Lave-légumes", q: 2 },
    { m: 15, groupe: "puisage", nom: "Point de puisage DN 15", q: 0.5, puisage: true },
    { m: 16, groupe: "puisage", nom: "Point de puisage DN 20", q: 1, puisage: true },
    { m: 17, groupe: "puisage", nom: "Point de puisage DN 25", q: 1.7, puisage: true }
  ];
  const GROUPES = { cuisson: "Cuisson", plonge: "Plonge et lavage", nettoyage: "Nettoyage et préparation", puisage: "Points de puisage pour le nettoyage seul (tableau A.2)" };
  const PAR_M = Object.fromEntries(EQUIPEMENTS.map(e => [e.m, e]));

  // NF EN 1825-2, annexe A.2 : tableau A.3 (eau par repas Vm, en litres) et tableau A.5 (pic de débit F).
  const ETABLISSEMENTS = {
    hotel: { nom: "Hôtel", vm: 100, f: 5.0 },
    restaurant: { nom: "Restaurant", vm: 50, f: 8.5 },
    hopital: { nom: "Hôpital", vm: 20, f: 13.0 },
    cuisine24h: { nom: "Cuisine professionnelle fonctionnant 24 h sur 24", vm: 10, f: 22.0 },
    cantine: { nom: "Cantine d'usine et de bureau", vm: 5, f: 20.0 },
    viande: { nom: "Préparation de viande, boucherie", viande: true }
  };
  // Tableaux A.4 et A.5 : selon le gros bétail traité par semaine (1 GV = 1 vache ou 2,5 porcs),
  // eau par kg de produit Vp (l/kg) et pic de débit F ; 100 kg de produit par GV à défaut d'information.
  const VIANDE = [
    { classe: "petite", nom: "petite (5 GV par semaine au plus)", gvMax: 5, vp: 20, f: 30.0 },
    { classe: "moyenne", nom: "moyenne (6 à 10 GV par semaine)", gvMax: 10, vp: 15, f: 35.0 },
    { classe: "grande", nom: "grande (11 à 40 GV par semaine)", gvMax: 40, vp: 10, f: 40.0 }
  ];
  const KG_PAR_GV = 100;

  // NF EN 1825-2, § 6.4 : débourbeur d'au moins 100 × TN litres ; 200 × TN recommandé pour les abattoirs
  // et installations semblables. NF EN 1825-1, § 5.5.4 : au moins 100 × TN litres.
  const DEBOURBEUR = { courant: 100, viande: 200 };
  // NF EN 1825-1, § 5.3.8 : stockage des graisses d'au moins 40 × TN litres.
  const STOCKAGE_PAR_TN = 40;
  // NF EN 1825-1, tableau 2 (TN ≥ 2, taille établie par construction, § 5.5.3 b) : surface 0,25 × TN m²,
  // volume de séparation 0,24 × TN m³, stockage 0,04 × TN m³.
  const CHAMBRE = { surface: 0.25, volume: 0.24, stockage: 0.04 };
  // NF EN 1825-1, tableau 1 : diamètre nominal minimal des tuyaux d'entrée et de sortie.
  const DN_MIN = [{ tnMax: 4, dn: 100 }, { tnMax: 7, dn: 125 }, { tnMax: 10, dn: 150 }, { tnMax: 25, dn: 200 }];
  // NF EN 1825-2, § 7.3 et 7.4 : pente d'au moins 2 % en amont, longueur de stabilisation d'au moins 10 × DN,
  // ventilation supplémentaire si l'évent le plus proche est à plus de 10 m en amont.
  const PENTE_AMONT = 0.02, STABILISATION_DN = 10, EVENT_MAX_M = 10, RAMEAU_VENTILE_M = 5;
  // NF EN 1825-2, § 8 : vidange au moins une fois par mois, de préférence tous les quinze jours.

  const EPS = 1e-9;
  const nombre = v => (v === "" || v == null || !isFinite(Number(v))) ? null : Number(v);
  const zDe = (table, n) => n <= 0 ? 0 : table[Math.min(n, 5)];
  const dnMin = tn => { for (const d of DN_MIN) if (tn <= d.tnMax + EPS) return d.dn; return null; };
  const tailleSuperieure = x => TAILLES.find(t => t >= x - EPS);
  const classeViande = gv => VIANDE.find(c => gv <= c.gvMax + EPS) || null;

  /* Débit d'après l'établissement (annexe A.2) : Qs = V × F / (3 600 × t). */
  function debitEtablissement(e) {
    const out = { erreurs: [], notes: [] };
    const type = ETABLISSEMENTS[e.type];
    if (!type) { out.erreurs.push(`Type d'établissement inconnu : ${e.type}.`); return out; }
    const t = nombre(e.heures);
    if (!(t > 0) || t > 24) out.erreurs.push("Durée de fonctionnement par jour à donner, entre 0 et 24 h (annexe A.2.2).");
    let V = nombre(e.volumeJour), F, detail = {};
    if (type.viande) {
      const gv = nombre(e.gvSemaine);
      if (!(gv > 0)) { out.erreurs.push("Nombre de gros bétail (GV) traité par semaine à donner (tableau A.4)."); return out; }
      const c = classeViande(gv);
      if (!c) { out.hors = true; out.notes.push({ niveau: "haute", texte: `${gv} GV par semaine dépasse les 40 GV du tableau A.4 : pour un abattoir ou une boucherie en gros, la taille se choisit sur des analyses faites sur le site.`, ref: "NF EN 1825-2, § 6.3" }); return out; }
      const jours = nombre(e.joursSemaine) > 0 ? nombre(e.joursSemaine) : 5;
      const mp = nombre(e.viandeJour) > 0 ? nombre(e.viandeJour) : KG_PAR_GV * gv / jours;
      const supp = nombre(e.volumeSupplementaire) > 0 ? nombre(e.volumeSupplementaire) : 0;
      F = c.f;
      detail = { classe: c.classe, classeNom: c.nom, gv, jours, mp, mpDefaut: !(nombre(e.viandeJour) > 0), vp: c.vp, supp };
      if (V == null) V = mp * c.vp + supp;
      else detail.mesure = true;
    } else {
      F = type.f;
      const M = nombre(e.repas);
      detail = { repas: M, vm: type.vm };
      if (V == null) {
        if (!(M > 0)) { out.erreurs.push("Nombre de repas par jour à donner (annexe A.2.2.1)."); return out; }
        V = M * type.vm;
      } else detail.mesure = true;
    }
    if (out.erreurs.length) return out;
    out.V = V; out.F = F; out.t = t; out.detail = detail; out.type = e.type; out.typeNom = type.nom;
    out.qs = V * F / (3600 * t);
    return out;
  }

  /* Débit d'après les équipements (annexe A.1) : Qs = Σ n × q × Z(n), un terme par type d'équipement. */
  function debitAppareils(a) {
    const out = { erreurs: [], notes: [], lignes: [] };
    const cumul = new Map();
    for (const l of (a.lignes || [])) {
      const n = Math.round(nombre(l.n) || 0);
      if (n < 0) { out.erreurs.push("Nombre d'équipements négatif."); continue; }
      if (n === 0) continue;
      if (l.m != null) {
        const e = PAR_M[l.m];
        if (!e) { out.erreurs.push(`Équipement inconnu : m = ${l.m}.`); continue; }
        const qFab = nombre(l.q);
        const cle = "m" + l.m + (qFab != null && Math.abs(qFab - e.q) > EPS ? "_" + qFab : "");
        const c = cumul.get(cle) || { m: e.m, nom: e.nom, q: qFab != null ? qFab : e.q, fabricant: qFab != null && Math.abs(qFab - e.q) > EPS, table: e.lv ? Z_LAVE_VAISSELLE : Z_COURANT, puisage: !!e.puisage, n: 0 };
        c.n += n; cumul.set(cle, c);
      } else {
        // autre équipement : q et Z donnés par des essais ou par le fabricant (annexe A.1)
        const q = nombre(l.q), z = nombre(l.z);
        if (!(q > 0) || !(z > 0)) { out.erreurs.push(`Équipement "${l.nom || "autre"}" : débit q et facteur Z du fabricant à donner (annexe A.1).`); continue; }
        cumul.set("autre" + cumul.size, { m: null, nom: l.nom || "Autre équipement", q, zFixe: z, fabricant: true, n });
      }
    }
    for (const c of cumul.values()) {
      const z = c.zFixe != null ? c.zFixe : zDe(c.table, c.n);
      out.lignes.push({ m: c.m, nom: c.nom, n: c.n, q: c.q, z, qnz: c.n * c.q * z, fabricant: c.fabricant, puisage: c.puisage });
    }
    out.lignes.sort((x, y) => (x.m == null ? 99 : x.m) - (y.m == null ? 99 : y.m));
    if (!out.lignes.length) { out.erreurs.push("Aucun équipement saisi (annexe A.1)."); return out; }
    const puisages = out.lignes.filter(l => l.puisage).reduce((s, l) => s + l.n, 0);
    if (puisages === 1) out.notes.push({ niveau: "info", texte: "Un seul point de puisage pour le nettoyage : l'annexe A.1 ne vise expressément que deux points ou plus ; il est compté par prudence, comme dans l'exemple 5 de l'annexe C.", ref: "NF EN 1825-2, annexe A.1" });
    if (out.lignes.some(l => l.fabricant)) out.notes.push({ niveau: "info", texte: "Valeur du fabricant utilisée à la place de celle du tableau pour au moins un équipement, comme le demande la note de l'annexe A.1.", ref: "NF EN 1825-2, annexe A.1, note" });
    out.qs = out.lignes.reduce((s, l) => s + l.qnz, 0);
    return out;
  }

  /* Calcul complet. p : projet (voir l'exemple de api_ia.js). Rend un objet sans fonction. */
  function calculer(p) {
    p = p || {};
    const R = { source: SOURCE, erreurs: [], alertes: [], hypotheses: [], methodes: {} };
    const alerte = (niveau, texte, ref, offre) => R.alertes.push(offre ? { niveau, texte, ref, offre: true } : { niveau, texte, ref });

    // 1. Débit de pointe Qs (§ 6.2.1)
    const e = p.etablissement || {}, a = p.appareils || {}, m = p.mesure || {};
    if (e.actif) {
      const r = debitEtablissement(e);
      R.methodes.etablissement = r;
      r.erreurs.forEach(x => R.erreurs.push(x)); r.notes.forEach(x => alerte(x.niveau, x.texte, x.ref));
    }
    if (a.actif) {
      const r = debitAppareils(a);
      R.methodes.appareils = r;
      r.erreurs.forEach(x => R.erreurs.push(x)); r.notes.forEach(x => alerte(x.niveau, x.texte, x.ref));
    }
    if (m.actif) {
      const q = nombre(m.qs);
      if (!(q > 0)) R.erreurs.push("Débit mesuré à donner, en l/s (§ 6.2.1 a).");
      else R.methodes.mesure = { qs: q };
    }
    const candidats = ["etablissement", "appareils", "mesure"].filter(k => R.methodes[k] && R.methodes[k].qs > 0).map(k => ({ methode: k, qs: R.methodes[k].qs }));
    if (!e.actif && !a.actif && !m.actif) R.erreurs.push("Aucune méthode de débit choisie : établissement, équipements ou mesure (§ 6.2.1).");
    if (!candidats.length) { R.calcule = false; return R; }
    candidats.sort((x, y) => y.qs - x.qs);
    R.qs = candidats[0].qs; R.qsMethode = candidats[0].methode; R.qsCandidats = candidats;
    if (candidats.length > 1) R.hypotheses.push("Plusieurs débits calculés : le plus fort est retenu, comme le recommande le § 6.2.1 quand le choix est incertain.");

    // 2. Facteurs (§ 6.2.2 à 6.2.4)
    const c = p.conditions || {};
    const ft = c.chaud ? FT.chaud : FT.normal;
    let fd = FD.cuisine;
    if (c.densite === "dense") fd = FD.dense;
    else if (c.densite === "autre") {
      const v = nombre(c.fd);
      if (!(v > 0) || v > 1.5) R.erreurs.push("Facteur de densité lu sur la figure 1 à donner, entre 0 et 1,5 (§ 6.2.3).");
      else { fd = v; if (v < 1) alerte("moyenne", `Facteur de densité ${v.toLocaleString("fr-FR")} lu sur la figure 1 : seulement quand la nature de la graisse ou de l'huile est bien connue ; 1,0 pour une cuisine.`, "NF EN 1825-2, § 6.2.3 et figure 1"); }
    }
    let fr = FR[c.detergents] != null ? FR[c.detergents] : FR.oui;
    if (c.detergents === "special") {
      const v = nombre(c.fr);
      if (v != null) { if (v < FR.special - EPS) R.erreurs.push("Cas spécial de détergents : fr d'au moins 1,5 (tableau 2)."); else fr = v; }
    }
    R.facteurs = { ft, fd, fr };

    // 3. Taille nominale (§ 6.1 ; NF EN 1825-1, § 4 ; NF EN 1825-2, § 5 pour la mise en parallèle)
    R.tnCalc = R.qs * ft * fd * fr;
    let k = 1, s = tailleSuperieure(R.tnCalc);
    if (s == null) { k = Math.ceil(R.tnCalc / 25 - EPS); s = tailleSuperieure(R.tnCalc / k); }
    R.norme = { nombre: k, tn: s };
    if (k > 1) alerte("moyenne", `Taille calculée ${fr2(R.tnCalc)}, au-delà de la plus grande taille recommandée (TN 25) : ${k} séparateurs de TN ${s} en parallèle, le débit réparti à parts égales.`, "NF EN 1825-2, § 5 ; NF EN 1825-1, § 4");
    if (R.tnCalc < 1 - EPS) alerte("info", "Taille calculée inférieure à 1 : TN 1 retenue. La NF EN 1825-1 ne vise pas les séparateurs des cuisines de logements individuels de taille inférieure à 1.", "NF EN 1825-1, § 1");

    let retenu = { nombre: k, tn: s, origine: "norme" };
    const ctl = p.controle || {};
    const imp = nombre(ctl.tnImposee);
    if (imp > 0) {
      if (imp > k * s + EPS) { retenu = { nombre: 1, tn: imp, origine: "collectivite" }; alerte("info", `La collectivité impose TN ${fr2(imp)}, plus que la norme (TN ${k > 1 ? k + " × " : ""}${s}) : TN ${fr2(imp)} retenue.`, "NF EN 1825-2, § 6.1"); }
      else if (imp < R.tnCalc - EPS) alerte("moyenne", `La collectivité impose TN ${fr2(imp)}, moins que la taille calculée selon la norme (${fr2(R.tnCalc)}) : la méthode d'un organisme de réglementation prime sur celle de la norme, mais TN ${k > 1 ? k + " × " : ""}${s} est gardée par prudence. À confirmer avec la collectivité.`, "NF EN 1825-2, § 6.1 ; NF EN 16933-2, § 10.5.3");
    }
    R.retenu = retenu;

    // 4. Volumes et diamètres
    const viande = !!(e.actif && e.type === "viande") || !!c.debourbeurRenforce;
    const coefDeb = viande ? DEBOURBEUR.viande : DEBOURBEUR.courant;
    const tn = retenu.tn;
    R.volumes = {
      debourbeurCoef: coefDeb, debourbeur_l: coefDeb * tn, debourbeurMinimum_l: DEBOURBEUR.courant * tn,
      stockage_l: STOCKAGE_PAR_TN * tn,
      chambre: tn >= 2 - EPS ? { surface_m2: CHAMBRE.surface * tn, volume_m3: CHAMBRE.volume * tn, stockage_m3: CHAMBRE.stockage * tn } : null,
      dnMin: dnMin(tn)
    };
    if (viande) R.hypotheses.push(`Débourbeur de ${coefDeb} × TN litres, recommandé pour les abattoirs et installations semblables (au moins 100 × TN dans tous les cas).`);

    // 5. Installation (§ 7.3 et 7.4)
    const ins = p.installation || {};
    const L = nombre(ins.longueurAmenee), dnA = nombre(ins.dnAmenee) > 0 ? nombre(ins.dnAmenee) : R.volumes.dnMin, ev = nombre(ins.distanceEvent);
    R.installation = {
      implantation: ins.implantation === "exterieur" ? "exterieur" : "interieur",
      pente: PENTE_AMONT, longueur_m: L, denivele_m: L > 0 ? L * PENTE_AMONT : null,
      dnAmenee: dnA, dnAmeneeDefaut: !(nombre(ins.dnAmenee) > 0), stabilisation_m: dnA ? STABILISATION_DN * dnA / 1000 : null,
      distanceEvent_m: ev, eventSupplementaire: ev != null ? ev > EVENT_MAX_M + EPS : null
    };
    if (dnA && R.volumes.dnMin && dnA < R.volumes.dnMin - EPS) alerte("haute", `Canalisation d'amenée en DN ${dnA}, plus petite que le DN ${R.volumes.dnMin} minimal des tuyaux d'entrée d'un séparateur de TN ${tn}.`, "NF EN 1825-1, tableau 1");
    if (R.installation.eventSupplementaire) alerte("moyenne", `L'évent le plus proche est à ${fr2(ev)} m en amont, plus de 10 m : une ventilation supplémentaire est à raccorder sur l'amenée, au plus près du séparateur.`, "NF EN 1825-2, § 7.4");

    // 6. Domaine de la norme (§ 1, § 4, § 6.3)
    if (c.emulsions) alerte("moyenne", "Graisses en grande partie émulsionnées (laiterie, fromagerie, produits de la pêche, point de vente équipé seulement de lave-vaisselle...) : le séparateur n'est efficace que sous certaines conditions, un traitement complémentaire peut être nécessaire.", "NF EN 1825-2, § 4");
    if (c.chaud) R.hypotheses.push("Eaux à plus de 60 °C, même occasionnellement (ft = 1,3). La réglementation locale peut aussi limiter la température au raccordement à l'égout (§ 7.3).");

    // 7. Contrôle d'une offre (VISA)
    const tnP = nombre(ctl.tnProposee);
    if (tnP > 0) {
      const nP = nombre(ctl.nombreProposes) > 0 ? Math.round(nombre(ctl.nombreProposes)) : 1;
      const capa = nP * tnP;
      const exige = Math.max(R.tnCalc, imp > 0 ? imp : 0);
      const debP = nombre(ctl.debourbeurPropose);
      const v = { nombre: nP, tn: tnP, capacite: capa, exige, conforme: capa >= exige - EPS, recommandee: TAILLES.includes(tnP) };
      const offre = nP > 1 ? `${nP} × TN ${fr2(tnP)} proposés` : `TN ${fr2(tnP)} proposée`;
      v.texte = v.conforme ? `${offre} : conforme${nP > 1 ? "s" : ""} (taille calculée ${fr2(R.tnCalc)}${imp > 0 ? `, TN ${fr2(imp)} imposée` : ""}).`
        : `${offre} : insuffisant${nP > 1 ? "s" : "e"}, il faut au moins ${fr2(exige)}${imp > 0 && imp >= R.tnCalc ? " (taille imposée par la collectivité)" : " (taille calculée selon la norme)"}.`;
      if (debP != null) {
        v.debourbeur_l = debP; v.debourbeurExige_l = coefDeb * tnP; v.debourbeurConforme = debP >= coefDeb * tnP - EPS;
        if (!v.debourbeurConforme) alerte("haute", `Débourbeur proposé de ${fr0(debP)} l${nP > 1 ? " par séparateur" : ""}, moins que les ${fr0(coefDeb * tnP)} l demandés pour ${nP > 1 ? "chaque séparateur de " : ""}TN ${fr2(tnP)} (${coefDeb} × TN).`, "NF EN 1825-2, § 6.4 ; NF EN 1825-1, § 5.5.4", true);
      }
      if (!v.conforme) alerte("haute", v.texte, "NF EN 1825-2, § 6.1", true);
      if (!v.recommandee) alerte("info", `TN ${fr2(tnP)} ne fait pas partie des tailles recommandées (1, 2, 4, 7, 10, 15, 20, 25), mais d'autres tailles sont admises.`, "NF EN 1825-1, § 4", true);
      R.controle = v;
    }
    const RANG = { haute: 0, moyenne: 1, info: 2 };
    R.alertes.sort((x, y) => RANG[x.niveau] - RANG[y.niveau]);
    R.calcule = true;
    return R;
  }

  const fr2 = x => (Math.round(x * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const fr0 = x => Math.round(x).toLocaleString("fr-FR");

  const API = { SOURCE, TAILLES, FT, FD, FR, MASSE_VOLUMIQUE_LIMITE, Z_COURANT, Z_LAVE_VAISSELLE, EQUIPEMENTS, GROUPES, ETABLISSEMENTS, VIANDE, KG_PAR_GV,
    DEBOURBEUR, STOCKAGE_PAR_TN, CHAMBRE, DN_MIN, PENTE_AMONT, STABILISATION_DN, EVENT_MAX_M, RAMEAU_VENTILE_M,
    dnMin, tailleSuperieure, classeViande, zDe, debitEtablissement, debitAppareils, calculer };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.EN1825 = API;
})(typeof window !== "undefined" ? window : this);
