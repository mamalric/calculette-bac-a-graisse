/* Calculette Bac à graisse : la page. Saisie, calcul à chaque changement (moteur src/en1825.js),
   résultat avec la coupe cotée, synthèse, note de calcul B27, enregistrement, pilotage par une IA. */
(function () {
  "use strict";
  const { ico, esc, message } = CHARTE;
  const E = EN1825, IA = B27_IA;
  const $ = id => document.getElementById(id);
  const CLE = "calculette_bag_projet";
  const VERSION = { v: "3", date: "2026-12-14" };

  const nf = (x, d = 2) => x == null || !isFinite(x) ? "" : Number(x).toLocaleString("fr-FR", { maximumFractionDigits: d });
  const nf2 = x => x == null || !isFinite(x) ? "" : Number(x).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf1 = x => Number(x).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nff = x => Number(x).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });   // facteurs : 1,0 ; 1,3 ; 0,85
  const val = el => el.value === "" ? null : Number(el.value);
  const ordreGroupes = ["cuisson", "plonge", "nettoyage", "puisage"];

  let P = null, R = null;

  /* ------------------------------------------------------------------ projet */
  function normaliser(p) {
    const v = IA.projetVide();
    p = p && typeof p === "object" ? p : {};
    const objet = x => x && typeof x === "object" && !Array.isArray(x);
    for (const k of ["etablissement", "mesure", "conditions", "controle", "installation"]) if (objet(p[k])) Object.assign(v[k], p[k]);
    v.appareils = { actif: !!(p.appareils && p.appareils.actif), lignes: p.appareils && Array.isArray(p.appareils.lignes) ? nettoyer(p.appareils.lignes.map(l => Object.assign({}, l))) : [] };
    v.affaire = objet(p.affaire) ? Object.assign({}, p.affaire) : {};
    if (p.projet && !v.affaire.projet) v.affaire.projet = p.projet;
    v.projet = v.affaire.projet || "";
    NOTE_B27.affaireParDefaut(v.affaire);
    return v;
  }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(P)); } catch (e) { /* stockage indisponible */ } }
  function lireSauvegarde() { try { return JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { return null; } }

  /* ------------------------------------------------------------------ aides */
  const AIDES = {
    type: { titre: "Type d'établissement", texte: () => `<p>Méthode de l'annexe A.2 de la NF EN 1825-2 : Qs = V × F / (3 600 × t), avec V = repas par jour × eau par repas.</p><table><tr><th>Type</th><th>Eau par repas</th><th>Pic F</th></tr>${Object.values(E.ETABLISSEMENTS).filter(t => !t.viande).map(t => `<tr><td>${esc(t.nom)}</td><td>${t.vm} l</td><td>${nf1(t.f)}</td></tr>`).join("")}</table><p>Tableaux A.3 et A.5. Le choix du type revient à l'ingénieur : la norme ne cite que ces cinq cas (une cantine scolaire ou un EHPAD s'y rattachent par analogie, à justifier).</p>` },
    gv: { titre: "Préparation de viande", texte: () => `<p>La classe dépend du gros bétail traité par semaine (1 GV = 1 vache ou 2,5 porcs) :</p><table><tr><th>Classe</th><th>Eau par kg</th><th>Pic F</th></tr>${E.VIANDE.map(c => `<tr><td>${esc(c.nom)}</td><td>${c.vp} l</td><td>${nf1(c.f)}</td></tr>`).join("")}</table><p>À défaut d'information, 100 kg de produits par GV (tableau A.4), répartis sur les jours de production. Au-delà de 40 GV par semaine (abattoir, boucherie en gros), la taille se choisit sur des analyses faites sur le site (§ 6.3).</p>` },
    heures: { titre: "Durée de fonctionnement", texte: "<p>Durée moyenne de fonctionnement journalier t, en heures, de l'ouverture de la cuisine à la fin de la plonge (annexe A.2.2). Par exemple 7 h à 15 h : 8 h.</p>" },
    supp: { titre: "Eaux usées en plus", texte: "<p>Volume quotidien d'eaux usées venant d'autres activités raccordées au même séparateur (service de collectivité, vente, snack), à ajouter au volume de la préparation de viande (annexe A.2.2.2).</p>" },
    volume: { titre: "Volume mesuré par jour", texte: "<p>Le volume moyen d'eaux usées par jour peut venir d'une mesure de la consommation d'eau ; il remplace alors le calcul par les repas ou par la viande (annexe A.2.2.1).</p>" },
    equipements: { titre: "Débit par les équipements", texte: "<p>Méthode de l'annexe A.1 : Qs = somme de n × q × Z(n), un terme par type d'équipement. Z(n), le facteur de fréquence, baisse avec le nombre d'équipements du même type (0,45 pour un, 0,2 à partir de cinq ; 0,6 à 0,3 pour les lave-vaisselle).</p><p>Les points de puisage ne comptent que s'ils servent seulement au nettoyage et ne sont raccordés à aucun équipement (tableau A.2). Si le fabricant donne un débit différent du tableau, c'est le sien qu'on prend (note de l'annexe A.1). Un équipement absent des tableaux : débit et facteur Z du fabricant ou d'essais.</p>" },
    mesure: { titre: "Débit mesuré", texte: "<p>Débit maximum d'eaux usées mesuré à l'entrée du séparateur, en l/s (§ 6.2.1 a), par exemple pour une cuisine existante.</p>" },
    ft: { titre: "Température (ft)", texte: "<p>ft = 1,3 si les eaux arrivent au séparateur à plus de 60 °C, toujours ou de temps en temps ; 1,0 sinon (tableau 1). Une eau chaude limite l'efficacité de la séparation.</p><p>Exemple : un lave-vaisselle qui rince à 85 °C et rejette directement au séparateur.</p>" },
    fd: { titre: "Masse volumique (fd)", texte: "<p>fd = 1,0 pour les cuisines, les abattoirs et la transformation de la viande et du poisson ; 1,5 pour une graisse ou une huile de plus de 0,94 g/cm³ (§ 6.2.3).</p><p>Quand la graisse est bien connue, fd peut être lu sur la figure 1 de la norme (moins de 1 pour une graisse légère). L'annexe B donne les masses volumiques : la plupart des huiles alimentaires sont entre 0,91 et 0,93 g/cm³.</p>" },
    fr: { titre: "Détergents (fr)", texte: "<p>fr = 1,0 s'il n'y a jamais de détergents ni de produits de rinçage ; 1,3 s'il y en a de temps en temps ou toujours ; au moins 1,5 dans les cas spéciaux, les hôpitaux par exemple (tableau 2). Les exemples d'hôpital de l'annexe C prennent 1,5.</p>" },
    debourbeur: { titre: "Débourbeur", texte: "<p>Le débourbeur fait au moins 100 litres par unité de taille nominale (NF EN 1825-2, § 6.4 ; NF EN 1825-1, § 5.5.4). Pour les abattoirs et les installations semblables, 200 litres par unité sont recommandés : coché d'office pour la préparation de viande.</p>" },
    emulsions: { titre: "Graisses émulsionnées", texte: "<p>Quand une grande partie des graisses est en émulsion (laiteries, fromageries, transformation du poisson, points de vente équipés seulement de lave-vaisselle), le séparateur n'est efficace que sous certaines conditions et un traitement complémentaire peut être nécessaire (§ 4). La norme ne traite pas les émulsions stables (§ 1).</p>" },
    implantation: { titre: "Implantation", texte: "<p>Près des sources d'eaux grasses, si possible ni dans un local non ventilé, ni dans une zone de passage ou de stationnement de véhicules, ni dans un stockage ; loin des fenêtres et des prises d'air ; facilement accessible au camion de vidange ; à l'abri du gel (§ 7.2). Dans un bâtiment, couvercles étanches aux odeurs (NF EN 1825-1, § 5.3.7).</p>" },
    amenee: { titre: "Canalisation d'amenée", texte: "<p>En amont du séparateur, pente d'au moins 2 % pour que la graisse ne se dépose pas (§ 7.3), sauf règle locale. Le passage de la verticale à l'horizontale se fait par deux coudes à 45° reliés par au moins 250 mm, puis une longueur droite d'au moins 10 fois le DN avant l'entrée.</p><p>La longueur saisie donne le dénivelé à prévoir.</p>" },
    event: { titre: "Ventilation", texte: "<p>L'amenée se prolonge par un évent, et les branchements de plus de 5 m sont ventilés. Si l'évent le plus proche est à plus de 10 m en amont du séparateur, une ventilation supplémentaire est raccordée au plus près de lui (§ 7.4).</p>" },
    imposee: { titre: "Taille imposée", texte: "<p>La collectivité peut fixer sa propre méthode ou une taille dans son règlement d'assainissement : sa prescription prime sur la méthode de la norme (NF EN 1825-2, § 6.1 ; NF EN 16933-2, § 10.5.3). Plus grande que le calcul, elle est retenue ; plus petite, le calcul est gardé et l'écart signalé.</p>" },
    proposee: { titre: "Taille proposée", texte: "<p>Pour un VISA : la taille de l'offre ou de la fiche produit est comparée à la taille calculée (et à la taille imposée). D'autres tailles que la liste recommandée sont admises (NF EN 1825-1, § 4) ; plusieurs séparateurs de même taille peuvent être montés en parallèle (NF EN 1825-2, § 5).</p>" }
  };

  /* ------------------------------------------------------------------ construction des champs */
  function construireChamps() {
    $("eType").innerHTML = Object.entries(E.ETABLISSEMENTS).map(([id, t]) => `<option value="${id}">${esc(t.viande ? t.nom + " (tableaux A.4 et A.5)" : `${t.nom} : ${t.vm} l par repas, pic ${nf1(t.f)}`)}</option>`).join("");
    $("iDn").innerHTML = `<option value="">Minimum du séparateur</option>` + [100, 110, 125, 150, 160, 200, 250].map(d => `<option value="${d}">DN ${d}</option>`).join("");
  }

  function lignesApp() { return P.appareils.lignes; }
  function ligneM(m) { return lignesApp().find(l => l.m === m); }
  function construireTableau() {
    const t = $("tabApp");
    let h = `<thead><tr><th class="g">Équipement</th><th>q (l/s)</th><th>Nombre</th><th>Z(n)</th><th>n × q × Z</th></tr></thead><tbody>`;
    for (const g of ordreGroupes) {
      h += `<tr class="groupe"><td colspan="5">${esc(E.GROUPES[g])}</td></tr>`;
      for (const e of E.EQUIPEMENTS.filter(x => x.groupe === g)) {
        h += `<tr data-m="${e.m}"><td class="g">${esc(e.nom)}</td><td><input type="number" class="q" min="0" step="0.1" placeholder="${nf(e.q)}" aria-label="Débit du fabricant, ${esc(e.nom)}" title="Débit du tableau : ${nf(e.q)} l/s. Saisir celui du fabricant s'il diffère."></td>`
          + `<td><span class="compteur"><button type="button" data-d="-1" aria-label="Un de moins">${ico("moins", 14)}</button><input type="number" class="n" min="0" step="1" aria-label="Nombre, ${esc(e.nom)}"><button type="button" data-d="1" aria-label="Un de plus">${ico("plus", 14)}</button></span></td><td class="z"></td><td class="nqz"></td></tr>`;
      }
    }
    const autres = lignesApp().filter(l => l.m == null);
    if (autres.length) {
      h += `<tr class="groupe"><td colspan="5">Autres équipements (valeurs du fabricant ou d'essais)</td></tr>`;
      lignesApp().forEach((l, i) => {
        if (l.m != null) return;
        h += `<tr data-autre="${i}"><td class="g"><input type="text" class="nom" value="${esc(l.nom || "")}" placeholder="Nom de l'équipement" aria-label="Nom de l'équipement"></td><td><input type="number" class="q" min="0" step="0.1" aria-label="Débit q du fabricant"></td>`
          + `<td><span class="compteur"><button type="button" data-d="-1" aria-label="Un de moins">${ico("moins", 14)}</button><input type="number" class="n" min="0" step="1" aria-label="Nombre"><button type="button" data-d="1" aria-label="Un de plus">${ico("plus", 14)}</button></span></td>`
          + `<td><input type="number" class="q zf" min="0" max="1" step="0.01" aria-label="Facteur Z du fabricant"></td><td class="nqz"></td></tr>`;
      });
    }
    h += `</tbody><tfoot><tr class="tot"><td class="g">Débit des équipements Qs</td><td></td><td></td><td></td><td id="totApp"></td></tr></tfoot>`;
    t.innerHTML = h;
    remplirTableau();
  }
  function remplirTableau() {
    $("tabApp").querySelectorAll("tr[data-m]").forEach(tr => {
      const l = ligneM(+tr.dataset.m);
      tr.querySelector("input.n").value = l && l.n ? l.n : "";
      const q = tr.querySelector("input.q"); q.value = l && l.q != null ? l.q : "";
    });
    $("tabApp").querySelectorAll("tr[data-autre]").forEach(tr => {
      const l = lignesApp()[+tr.dataset.autre];
      tr.querySelector("input.n").value = l.n || "";
      tr.querySelector("input.q:not(.zf)").value = l.q != null ? l.q : "";
      tr.querySelector("input.zf").value = l.z != null ? l.z : "";
    });
    majTableau();
  }
  function majTableau() {
    let tot = 0;
    $("tabApp").querySelectorAll("tr[data-m]").forEach(tr => {
      const e = E.EQUIPEMENTS.find(x => x.m === +tr.dataset.m), l = ligneM(e.m);
      const n = l ? Math.max(0, Math.round(l.n || 0)) : 0, q = l && l.q != null ? l.q : e.q;
      const z = E.zDe(e.lv ? E.Z_LAVE_VAISSELLE : E.Z_COURANT, n), v = n * q * z;
      tr.classList.toggle("actif", n > 0);
      tr.querySelector("input.q").classList.toggle("fab", !!(l && l.q != null && l.q !== e.q));
      tr.querySelector(".z").textContent = n ? nf(z) : "";
      tr.querySelector(".nqz").textContent = n ? nf(v, 3) : "";
      tot += v;
    });
    $("tabApp").querySelectorAll("tr[data-autre]").forEach(tr => {
      const l = lignesApp()[+tr.dataset.autre], n = Math.max(0, Math.round(l.n || 0)), v = n * (l.q || 0) * (l.z || 0);
      tr.classList.toggle("actif", n > 0);
      tr.querySelector(".nqz").textContent = n ? nf(v, 3) : "";
      tot += v;
    });
    $("totApp").textContent = tot ? nf(tot, 3) + " l/s" : "";
  }
  function brancherTableau() {
    const t = $("tabApp");
    const ligne = tr => {
      if (tr.dataset.m) { const m = +tr.dataset.m; let l = ligneM(m); if (!l) { l = { m, n: 0 }; lignesApp().push(l); } return l; }
      return lignesApp()[+tr.dataset.autre];
    };
    const activer = () => { if (!P.appareils.actif && lignesApp().some(l => l.n > 0)) { P.appareils.actif = true; $("actApp").checked = true; } };
    t.addEventListener("click", ev => {
      const b = ev.target.closest("button[data-d]"); if (!b) return;
      const tr = b.closest("tr"), l = ligne(tr);
      l.n = Math.max(0, Math.round((l.n || 0) + Number(b.dataset.d)));
      tr.querySelector("input.n").value = l.n || "";
      if (tr.dataset.autre != null && l.n === 0 && !l.q && !l.nom) { P.appareils.lignes.splice(+tr.dataset.autre, 1); construireTableau(); }
      activer(); majTableau(); maj();
    });
    t.addEventListener("input", ev => {
      const el = ev.target, tr = el.closest("tr"); if (!tr || tr.classList.contains("groupe")) return;
      const l = ligne(tr);
      if (el.classList.contains("n")) l.n = Math.max(0, Math.round(val(el) || 0));
      else if (el.classList.contains("zf")) l.z = val(el);
      else if (el.classList.contains("q")) l.q = val(el);
      else if (el.classList.contains("nom")) l.nom = el.value;
      activer(); majTableau(); maj();
    });
  }
  // à l'ouverture d'un projet : les lignes du tableau sans nombre ni débit du fabricant ne sont pas gardées
  // (pendant la saisie, elles restent, pour que les numéros des autres équipements ne bougent pas)
  const nettoyer = lignes => lignes.filter(l => l.m == null || l.n > 0 || l.q != null);

  /* ------------------------------------------------------------------ champs <-> projet */
  const CHAMPS = [
    ["eRepas", "etablissement", "repas"], ["eHeures", "etablissement", "heures"], ["eGv", "etablissement", "gvSemaine"], ["eJours", "etablissement", "joursSemaine"],
    ["eKg", "etablissement", "viandeJour"], ["eSupp", "etablissement", "volumeSupplementaire"], ["eVolume", "etablissement", "volumeJour"],
    ["mQs", "mesure", "qs"], ["cFd", "conditions", "fd"], ["cFr", "conditions", "fr"],
    ["iLong", "installation", "longueurAmenee"], ["iEvent", "installation", "distanceEvent"],
    ["kImp", "controle", "tnImposee"], ["kProp", "controle", "tnProposee"], ["kNb", "controle", "nombreProposes"], ["kDeb", "controle", "debourbeurPropose"]
  ];
  const SEGMENTS = [["sFd", "conditions", "densite"], ["sFr", "conditions", "detergents"], ["sImpl", "installation", "implantation"]];
  function remplir() {
    $("nomProjet").value = P.affaire.projet || "";
    $("actEtab").checked = !!P.etablissement.actif; $("actApp").checked = !!P.appareils.actif; $("actMes").checked = !!P.mesure.actif;
    $("eType").value = P.etablissement.type;
    for (const [id, s, k] of CHAMPS) $(id).value = P[s][k] == null ? "" : P[s][k];
    $("iDn").value = P.installation.dnAmenee == null ? "" : String(P.installation.dnAmenee);
    $("cChaud").checked = !!P.conditions.chaud; $("cEmulsions").checked = !!P.conditions.emulsions; $("cRenforce").checked = !!P.conditions.debourbeurRenforce;
    for (const [id, s, k] of SEGMENTS) $(id).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === P[s][k])));
    remplirTableau();
    remplirAffaire();
    visibilites();
  }
  function remplirAffaire() {
    NOTE_B27.formulaireAffaire($("formAffaire"), P.affaire, k => { if (k === "projet") { $("nomProjet").value = P.affaire.projet; P.projet = P.affaire.projet; } sauver(); });
  }
  function visibilites() {
    const viande = P.etablissement.type === "viande";
    document.querySelectorAll(".si-viande").forEach(el => { el.hidden = !viande; });
    document.querySelectorAll(".si-repas").forEach(el => { el.hidden = viande; });
    document.querySelector(".si-fd").hidden = P.conditions.densite !== "autre";
    document.querySelector(".si-fr").hidden = P.conditions.detergents !== "special";
    $("pEtab").classList.toggle("inactif", !P.etablissement.actif);
    $("pApp").classList.toggle("inactif", !P.appareils.actif);
    $("pMes").classList.toggle("inactif", !P.mesure.actif);
    const office = viande && P.etablissement.actif;
    $("cRenforce").disabled = office;
    $("cRenforce").checked = office || !!P.conditions.debourbeurRenforce;
    $("cRenforce").closest("label").title = office ? "D'office pour la préparation de viande (NF EN 1825-2, § 6.4)" : "";
  }
  function brancherChamps() {
    for (const [id, s, k] of CHAMPS) $(id).addEventListener("input", () => { P[s][k] = val($(id)); maj(); });
    $("eType").addEventListener("change", () => { P.etablissement.type = $("eType").value; if (P.etablissement.type === "hopital" && P.conditions.detergents === "oui") { P.conditions.detergents = "special"; remplir(); message("Hôpital : détergents en cas spécial, fr = 1,5 (tableau 2)."); } visibilites(); maj(); });
    $("iDn").addEventListener("change", () => { P.installation.dnAmenee = $("iDn").value ? Number($("iDn").value) : null; maj(); });
    $("actEtab").addEventListener("change", () => { P.etablissement.actif = $("actEtab").checked; visibilites(); maj(); });
    $("actApp").addEventListener("change", () => { P.appareils.actif = $("actApp").checked; visibilites(); maj(); });
    $("actMes").addEventListener("change", () => { P.mesure.actif = $("actMes").checked; visibilites(); maj(); });
    $("cChaud").addEventListener("change", () => { P.conditions.chaud = $("cChaud").checked; maj(); });
    $("cEmulsions").addEventListener("change", () => { P.conditions.emulsions = $("cEmulsions").checked; maj(); });
    $("cRenforce").addEventListener("change", () => { P.conditions.debourbeurRenforce = $("cRenforce").checked; maj(); });
    for (const [id, s, k] of SEGMENTS) $(id).addEventListener("click", ev => {
      const b = ev.target.closest("button[data-v]"); if (!b) return;
      P[s][k] = b.dataset.v;
      $(id).querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      visibilites(); maj();
    });
    $("nomProjet").addEventListener("input", () => { P.affaire.projet = $("nomProjet").value; P.projet = P.affaire.projet; const f = $("aff_projet"); if (f) f.value = P.affaire.projet; sauver(); majResume(); });
    $("bAutre").addEventListener("click", () => { P.appareils.lignes.push({ m: null, nom: "", n: 1, q: null, z: null }); P.appareils.actif = true; $("actApp").checked = true; visibilites(); construireTableau(); maj(); const d = $("tabApp").querySelector("tr[data-autre]:last-of-type input.nom"); if (d) d.focus(); });
    brancherTableau();
  }

  /* ------------------------------------------------------------------ calcul et affichage */
  function maj() {
    R = E.calculer(P);
    sauver();
    afficher();
  }
  const NOMS_M = { etablissement: "établissement", appareils: "équipements", mesure: "mesure" };
  function tailleTexte(ret) { return (ret.nombre > 1 ? ret.nombre + " × " : "") + "TN " + nf(ret.tn); }
  function afficher() {
    // lignes de calcul sous chaque méthode
    const me = R.methodes.etablissement, la = $("lEtab");
    la.classList.remove("err");
    if (!P.etablissement.actif) la.textContent = "";
    else if (me && me.qs != null) {
      const d = me.detail || {};
      let v;
      if (d.mesure) v = `V mesuré = ${nf(me.V, 0)} l/j`;
      else if (P.etablissement.type === "viande") v = `Mp = ${d.mpDefaut ? `100 kg × ${nf(d.gv)} GV / ${nf(d.jours)} j = ` : ""}${nf(d.mp, 1)} kg/j, classe ${d.classeNom} ; V = ${nf(d.mp, 1)} × ${d.vp} l/kg${d.supp ? ` + ${nf(d.supp, 0)} l` : ""} = ${nf(me.V, 0)} l/j`;
      else v = `V = ${nf(d.repas, 0)} repas × ${d.vm} l = ${nf(me.V, 0)} l/j`;
      la.innerHTML = `${esc(v)} ; Qs = ${nf(me.V, 0)} × ${nf1(me.F)} / (3 600 × ${nf(me.t)}) = <b>${nf2(me.qs)} l/s</b>`;
    } else if (me && me.erreurs.length) {
      const et = P.etablissement, vide = [et.repas, et.heures, et.gvSemaine, et.volumeJour].every(x => x == null);
      la.textContent = vide ? (et.type === "viande" ? "Saisir le gros bétail traité par semaine et la durée de fonctionnement." : "Saisir les repas par jour et la durée de fonctionnement.") : me.erreurs.join(" ");
      la.classList.toggle("err", !vide);
    } else la.textContent = "";
    const ma = R.methodes.appareils, lb = $("lApp");
    lb.classList.remove("err");
    if (!P.appareils.actif) lb.textContent = "";
    else if (ma && ma.qs != null) lb.innerHTML = `Qs = Σ n × q × Z(n) = <b>${nf2(ma.qs)} l/s</b>`;
    else if (ma && ma.erreurs.length) { lb.textContent = ma.erreurs.join(" "); lb.classList.add("err"); }
    $("vFt").textContent = `ft = ${nf1(P.conditions.chaud ? E.FT.chaud : E.FT.normal)}`;
    $("vFd").textContent = R.facteurs ? `fd = ${nff(R.facteurs.fd)}` : "";
    $("vFr").textContent = R.facteurs ? `fr = ${nff(R.facteurs.fr)}` : "";

    const ok = R.calcule;
    const hautes = ok ? R.alertes.filter(a => a.niveau === "haute" && !a.offre) : [];   // l'offre contrôlée a son propre verdict
    if (!ok) {
      $("verdict").innerHTML = `<div class="verdict attente">${ico("info", 22)}<div><div class="v-titre">Saisir un débit</div><div class="v-sous">Par l'établissement (repas et heures), par les équipements ou par une mesure. Les données manquantes sont signalées sous chaque méthode.</div></div></div>`;
      $("chiffres").innerHTML = ""; $("coupe").innerHTML = COUPE.svg(null); $("alertes").innerHTML = ""; $("debits").innerHTML = ""; $("hypotheses").innerHTML = "";
      majResume(); return;
    }
    const f = R.facteurs, ret = R.retenu;
    const chacun = ret.nombre > 1 ? " par séparateur" : "";   // volumes et DN valent pour chacun des séparateurs en parallèle
    const etat = hautes.length ? "ko" : "ok";
    const pourquoi = ret.origine === "collectivite" ? "taille imposée par la collectivité, plus grande que le calcul"
      : ret.nombre > 1 ? `${ret.nombre} séparateurs en parallèle (§ 5)` : "taille recommandée immédiatement supérieure (§ 6.1)";
    $("verdict").innerHTML = `<div class="verdict ${etat}">${ico(etat === "ok" ? "succes" : "attention", 26)}<div><div class="v-titre">${tailleTexte(ret)}</div>`
      + `<div class="v-sous">Qs ${nf2(R.qs)} l/s × ft ${nf1(f.ft)} × fd ${nff(f.fd)} × fr ${nff(f.fr)} = ${nf2(R.tnCalc)} : ${pourquoi}</div></div></div>`;
    const ch = [
      [nf2(R.qs), "l/s", `Débit de pointe Qs (${NOMS_M[R.qsMethode]})`],
      [nf2(R.tnCalc), "", "Taille calculée"],
      [nf(R.volumes.debourbeur_l, 0), "l", `Débourbeur${chacun}, au moins (${R.volumes.debourbeurCoef} × TN)`],
      [nf(R.volumes.stockage_l, 0), "l", `Graisses stockées${chacun}, au moins (40 × TN)`],
      ["DN " + R.volumes.dnMin, "", "Entrée et sortie, au moins"]
    ];
    if (R.installation.denivele_m != null) ch.push([nf(R.installation.denivele_m * 100, 0), "cm", `Dénivelé de l'amenée (2 % sur ${nf(R.installation.longueur_m)} m)`]);
    if (R.installation.stabilisation_m != null) ch.push([nf(R.installation.stabilisation_m), "m", `Longueur droite avant l'entrée (10 × DN ${R.installation.dnAmenee})`]);
    if (ret.nombre > 1) ch.push([String(ret.nombre), "", "Séparateurs en parallèle"]);
    $("chiffres").innerHTML = ch.map(([v, u, l]) => `<div class="chiffre"><div class="val">${esc(v)}${u ? `<small>${esc(u)}</small>` : ""}</div><div class="lib">${esc(l)}</div></div>`).join("");
    $("coupe").innerHTML = COUPE.svg(R);
    const al = R.alertes.slice();
    if (R.controle && R.controle.conforme) al.unshift({ niveau: "ok", texte: R.controle.texte + (R.controle.debourbeurConforme ? ` Débourbeur de ${nf(R.controle.debourbeur_l, 0)} l${R.controle.nombre > 1 ? " par séparateur" : ""} : conforme.` : ""), ref: "NF EN 1825-2, § 6.1" });
    $("alertes").innerHTML = al.map(a => `<li class="${a.niveau}">${esc(a.texte)}${a.ref ? `<span class="ref">${esc(a.ref)}</span>` : ""}</li>`).join("");
    if (R.qsCandidats.length > 1) {
      $("debits").innerHTML = `<h3>Débits comparés (§ 6.2.1)</h3><table class="res"><thead><tr><th class="g">Méthode</th><th>Qs</th><th></th></tr></thead><tbody>`
        + R.qsCandidats.map(c => `<tr${c.methode === R.qsMethode ? ' class="choisi"' : ""}><td class="g">${esc({ etablissement: "Type d'établissement (annexe A.2)", appareils: "Équipements (annexe A.1)", mesure: "Mesure" }[c.methode])}</td><td>${nf2(c.qs)} l/s</td><td>${c.methode === R.qsMethode ? "retenu" : ""}</td></tr>`).join("") + "</tbody></table>";
    } else $("debits").innerHTML = "";
    $("hypotheses").innerHTML = R.hypotheses.map(h => `<li>${esc(h)}</li>`).join("");
    majResume();
  }
  function majResume() {
    if (!R || !R.calcule) { CHARTE.resume([{ etat: "attente", texte: "Débit à saisir", ico: "info", onglet: "calcul" }]); return; }
    const p = [{ etat: R.alertes.some(a => a.niveau === "haute" && !a.offre) ? "ko" : "ok", texte: tailleTexte(R.retenu), ico: "bac", onglet: "calcul", titre: "Taille nominale retenue" },
      { etat: "attente", texte: `Qs ${nf2(R.qs)} l/s`, ico: "jauge", onglet: "calcul" }];
    if (R.controle) p.push({ etat: R.controle.conforme ? "ok" : "ko", texte: R.controle.conforme ? "Offre conforme" : "Offre insuffisante", ico: R.controle.conforme ? "succes" : "echec", onglet: "calcul" });
    CHARTE.resume(p);
  }

  /* ------------------------------------------------------------------ synthèse */
  function synthese() {
    if (!R || !R.calcule) return "Calcul incomplet : " + (R ? R.erreurs.join(" ") : "");
    const L = [], ret = R.retenu, f = R.facteurs;
    L.push(`Séparateur à graisses${P.affaire.projet ? " - " + P.affaire.projet : ""}`);
    L.push("NF EN 1825-2 (novembre 2002), § 6 et annexe A ; NF EN 1825-1 (décembre 2004)");
    L.push("");
    const me = R.methodes.etablissement;
    const desc = { etablissement: me && me.qs != null ? `type d'établissement : ${me.typeNom.toLowerCase()}${me.detail && me.detail.repas ? `, ${nf(me.detail.repas, 0)} repas par jour` : ""}, ${nf(me.t)} h par jour` : "", appareils: "équipements raccordés, annexe A.1", mesure: "débit mesuré" };
    L.push(`Débit de pointe Qs : ${nf2(R.qs)} l/s (${desc[R.qsMethode]})`);
    if (R.qsCandidats.length > 1) L.push(`  autres débits calculés : ${R.qsCandidats.filter(c => c.methode !== R.qsMethode).map(c => `${NOMS_M[c.methode]} ${nf2(c.qs)} l/s`).join(", ")} ; le plus fort est retenu (§ 6.2.1)`);
    L.push(`Facteurs : ft ${nf1(f.ft)} ; fd ${nff(f.fd)} ; fr ${nff(f.fr)}`);
    L.push(`Taille calculée : ${nf2(R.qs)} × ${nf1(f.ft)} × ${nff(f.fd)} × ${nff(f.fr)} = ${nf2(R.tnCalc)}`);
    L.push(`Taille nominale retenue : ${tailleTexte(ret)}${ret.origine === "collectivite" ? " (imposée par la collectivité)" : ""}`);
    L.push(`Débourbeur : au moins ${nf(R.volumes.debourbeur_l, 0)} l ; stockage des graisses : au moins ${nf(R.volumes.stockage_l, 0)} l${ret.nombre > 1 ? ` ; pour chacun des ${ret.nombre} séparateurs` : ""}`);
    L.push(`Tuyaux d'entrée et de sortie : au moins DN ${R.volumes.dnMin}`);
    const ins = R.installation;
    L.push(`Amenée : pente d'au moins 2 %${ins.denivele_m != null ? ` (${nf(ins.denivele_m * 100, 0)} cm sur ${nf(ins.longueur_m)} m)` : ""}, longueur droite d'au moins ${nf(ins.stabilisation_m)} m avant l'entrée`);
    L.push("Vidange : au moins une fois par mois, de préférence tous les quinze jours, sauf autre prescription (§ 8)");
    if (R.controle) L.push("", "Contrôle : " + R.controle.texte + (R.controle.debourbeur_l != null ? ` Débourbeur proposé ${nf(R.controle.debourbeur_l, 0)} l${R.controle.nombre > 1 ? " par séparateur" : ""} pour ${nf(R.controle.debourbeurExige_l, 0)} l demandés : ${R.controle.debourbeurConforme ? "conforme" : "insuffisant"}.` : ""));
    if (R.alertes.length) { L.push("", "Points d'attention :"); R.alertes.forEach(a => L.push(`  - ${a.texte} (${a.ref})`)); }
    return L.join("\n");
  }

  /* ------------------------------------------------------------------ note de calcul */
  function construireNote() {
    const a = NOTE_B27.affaireParDefaut(P.affaire);
    const n = new NoteB27(a, "Dimensionnement du séparateur à graisses", "séparateur à graisses");
    const r = R, f = r.facteurs, ret = r.retenu, me = r.methodes.etablissement, ma = r.methodes.appareils;
    const remis = NOTE_B27.remis;

    n.titre1("Objet et textes de référence");
    n.para(`La présente note dimensionne le séparateur à graisses${a.projet ? " de l'opération " + a.projet : ""} : débit de pointe des eaux grasses, taille nominale, volumes du débourbeur et du stockage des graisses, diamètres de raccordement, prescriptions d'installation et d'entretien.`);
    n.puces([
      "**NF EN 1825-2** (novembre 2002) : choix des tailles nominales (§ 6 et annexe A, normative), implantation et raccordement (§ 7), fonctionnement et entretien (§ 8).",
      "**NF EN 1825-1** (décembre 2004) : tailles nominales recommandées (§ 4), diamètres minimaux des tuyaux (tableau 1), stockage des graisses (§ 5.3.8), débourbeur (§ 5.5.4).",
      "**NF EN 16933-2** (septembre 2017), § 10.5.3 : sauf prescription de la collectivité, la taille nominale se calcule selon l'article 6 de la NF EN 1825-2."
    ]);
    n.encadre("le règlement d'assainissement de la collectivité peut imposer sa propre méthode ou une taille ; sa prescription prime alors sur la méthode de la norme (NF EN 1825-2, § 6.1).", "Règle locale", "info");

    n.titre1("Données d'entrée");
    if (me && me.qs != null) {
      n.titre2("Établissement");
      const d = me.detail || {};
      const lignes = [["Type d'établissement", me.typeNom, "tableaux A.3 à A.5"]];
      if (P.etablissement.type === "viande") {
        lignes.push(["Gros bétail traité", `${nf(d.gv)} GV par semaine (classe ${d.classeNom})`, "tableau A.4"]);
        lignes.push(["Produits à base de viande Mp", `${nf(d.mp, 1)} kg par jour${d.mpDefaut ? ` (100 kg par GV sur ${nf(d.jours)} jours)` : ""}`, "tableau A.4"]);
        lignes.push(["Eau par kg de produit Vp", `${d.vp} l`, "tableau A.4"]);
        if (d.supp) lignes.push(["Eaux usées en plus", `${nf(d.supp, 0)} l par jour`, "annexe A.2.2.2"]);
      } else if (!d.mesure) {
        lignes.push(["Repas par jour M", nf(d.repas, 0), ""]);
        lignes.push(["Eau par repas Vm", `${d.vm} l`, "tableau A.3"]);
      }
      if (d.mesure) lignes.push(["Volume d'eaux usées mesuré V", `${nf(me.V, 0)} l par jour`, "annexe A.2.2.1"]);
      lignes.push(["Pic de débit F", nf1(me.F), "tableau A.5"]);
      lignes.push(["Fonctionnement par jour t", `${nf(me.t)} h`, "annexe A.2.2"]);
      n.tableau(["Donnée", "Valeur", "Source (NF EN 1825-2)"], lignes);
    }
    if (ma && ma.qs != null) {
      n.titre2("Équipements raccordés");
      const L = ma.lignes.map(l => [l.m != null ? String(l.m) : "", l.nom + (l.fabricant ? " (valeur du fabricant)" : ""), String(l.n), nf(l.q), nf(l.z), nf(l.qnz, 3)]);
      L.push(["", "**Qs = Σ n × q × Z(n)**", "", "", "", `**${nf(ma.qs, 3)}**`]);
      n.tableau(["m", "Équipement", "n", "q (l/s)", "Z(n)", "n × q × Z (l/s)"], L, { droite: [2, 3, 4, 5], total: true, largeurs: [6, 46, 8, 12, 10, 18], legende: "Débits q et facteurs de fréquence Z(n) des tableaux A.1 et A.2 de la NF EN 1825-2, sauf valeur du fabricant (note de l'annexe A.1)." });
    }
    if (r.methodes.mesure) { n.titre2("Débit mesuré"); n.para(`Débit maximum d'eaux usées mesuré : **${nf2(r.methodes.mesure.qs)} l/s** (§ 6.2.1 a).`); }
    n.titre2("Conditions des eaux");
    const dens = P.conditions.densite === "dense" ? "graisse de plus de 0,94 g/cm³" : P.conditions.densite === "autre" ? "valeur lue sur la figure 1" : "cuisine, viande ou poisson";
    const det = { jamais: "jamais de détergents ni de produits de rinçage", oui: "détergents ou produits de rinçage, de temps en temps ou toujours", special: "cas spécial (hôpital par exemple)" }[P.conditions.detergents] || "";
    n.tableau(["Facteur", "Condition", "Valeur", "Source (NF EN 1825-2)"], [
      ["Température ft", P.conditions.chaud ? "eaux à plus de 60 °C, au moins occasionnellement" : "eaux à 60 °C au plus", nf1(f.ft), "§ 6.2.2, tableau 1"],
      ["Densité fd", dens, nff(f.fd), "§ 6.2.3"],
      ["Détergents fr", det, nff(f.fr), "§ 6.2.4, tableau 2"]
    ], { droite: [2], largeurs: [18, 48, 10, 24] });

    n.titre1("Débit de pointe Qs");
    if (me && me.qs != null) {
      const d = me.detail || {};
      const v = d.mesure ? `V = ${nf(me.V, 0)} l par jour (mesuré)` : P.etablissement.type === "viande" ? `V = Mp × Vp${d.supp ? " + volume en plus" : ""} = ${nf(d.mp, 1)} × ${d.vp}${d.supp ? ` + ${nf(d.supp, 0)}` : ""} = ${nf(me.V, 0)} l par jour` : `V = M × Vm = ${nf(d.repas, 0)} × ${d.vm} = ${nf(me.V, 0)} l par jour`;
      n.para(`Par le type d'établissement (annexe A.2) : ${v}, puis Qs = V × F / (3 600 × t) = ${nf(me.V, 0)} × ${nf1(me.F)} / (3 600 × ${nf(me.t)}) = **${nf2(me.qs)} l/s**.`);
    }
    if (ma && ma.qs != null) n.para(`Par les équipements raccordés (annexe A.1) : Qs = Σ n × q × Z(n) = **${nf2(ma.qs)} l/s**.`);
    if (r.methodes.mesure) n.para(`Par la mesure : **${nf2(r.methodes.mesure.qs)} l/s**.`);
    if (r.qsCandidats.length > 1) n.para(`Le § 6.2.1 recommande de retenir le plus fort des débits calculés quand le choix est incertain : **Qs = ${nf2(r.qs)} l/s** (${NOMS_M[r.qsMethode]}).`);

    n.titre1("Taille nominale");
    n.para(`Taille nominale calculée (§ 6.1) : TN = Qs × ft × fd × fr = ${nf2(r.qs)} × ${nf1(f.ft)} × ${nff(f.fd)} × ${nff(f.fr)} = **${nf2(r.tnCalc)}**.`);
    n.para(r.norme.nombre > 1
      ? `La taille calculée dépasse la plus grande taille recommandée (TN 25) : ${r.norme.nombre} séparateurs de TN ${r.norme.tn} montés en parallèle, le débit réparti à parts égales (NF EN 1825-2, § 5).`
      : `On retient la taille recommandée immédiatement supérieure, parmi 1, 2, 4, 7, 10, 15, 20 et 25 (NF EN 1825-1, § 4) : **TN ${r.norme.tn}**.`);
    if (ret.origine === "collectivite") n.encadre(`la collectivité impose TN ${nf(ret.tn)}, plus que le calcul : cette taille est retenue.`, "Taille imposée", "info");
    n.chiffresCles([[nf2(r.qs), "l/s", "Débit de pointe Qs"], [nf2(r.tnCalc), "", "Taille calculée"], [tailleTexte(ret), "", "Taille nominale retenue"], [nf(r.volumes.debourbeur_l, 0), "l", ret.nombre > 1 ? "Débourbeur par séparateur, au moins" : "Débourbeur, au moins"]]);

    n.titre1("Volumes et raccordements");
    const V = r.volumes, Lv = [
      ["Débourbeur", `au moins ${nf(V.debourbeur_l, 0)} l (${V.debourbeurCoef} × TN)`, V.debourbeurCoef > 100 ? "NF EN 1825-2, § 6.4 (200 × TN recommandé pour les abattoirs et installations semblables)" : "NF EN 1825-2, § 6.4 ; NF EN 1825-1, § 5.5.4"],
      ["Stockage des graisses", `au moins ${nf(V.stockage_l, 0)} l (40 × TN)`, "NF EN 1825-1, § 5.3.8"],
      ["Tuyaux d'entrée et de sortie", `au moins DN ${V.dnMin}`, "NF EN 1825-1, tableau 1"]
    ];
    if (V.chambre) Lv.push(["Chambre de séparation, taille établie par construction", `surface ${nf(V.chambre.surface_m2)} m², volume ${nf(V.chambre.volume_m3)} m³, stockage ${nf(V.chambre.stockage_m3)} m³ au moins`, "NF EN 1825-1, § 5.5.3 b et tableau 2"]);
    n.tableau(["Élément", "Valeur minimale", "Source"], Lv, { largeurs: [28, 36, 36] });
    if (ret.nombre > 1) n.note(`Valeurs par séparateur, pour chacun des ${ret.nombre} séparateurs de TN ${ret.tn}.`);
    n.note("Si l'on attend plus de graisses que la normale, le § 6.1 de la NF EN 1825-2 propose une taille supérieure, un stockage des graisses hors du séparateur ou des vidanges plus fréquentes.");
    n.figureSvg(COUPE.svg(r), "Coupe de principe du séparateur, cotée avec les minimums du calcul.");

    n.titre1("Installation et entretien");
    const ins = r.installation;
    n.titre2("Ce qui est raccordé");
    n.puces(["Seulement les eaux chargées de graisses et d'huiles végétales ou animales : ni eaux vannes, ni eaux pluviales, ni liquides légers (huiles minérales, carburants), NF EN 1825-2, § 7.1.",
      "Siphons de sol munis de paniers amovibles pour le nettoyage ; pas de débourbeur alimenté par le dessus à travers une grille (§ 7.3)."]);
    n.titre2("Implantation");
    n.puces([
      "Près des sources d'eaux grasses ; si possible ni dans un local non ventilé, ni dans une zone de passage ou de stationnement de véhicules, ni dans un stockage ; à distance des locaux occupés, des fenêtres et des prises d'air (odeurs, mouches), NF EN 1825-2, § 7.2.",
      "Accès facile au camion de vidange ; à l'abri du gel ; tous les éléments à entretenir accessibles à tout moment (§ 7.2).",
      ins.implantation === "interieur" ? "Dans le bâtiment : couvercles étanches aux odeurs (NF EN 1825-1, § 5.3.7)." : "À l'extérieur, enterré : tampons de classe adaptée aux charges (NF EN 1825-1, § 5.3.7) et appui de la plaque prévu pour ne pas charger le séparateur au-delà de sa résistance (NF EN 1825-2, § 7.2)."
    ]);
    n.titre2("Canalisations");
    n.puces([
      `Amenée par gravité, avec une pente d'au moins 2 % en amont du séparateur, sauf règle locale${ins.denivele_m != null ? ` : dénivelé d'au moins ${nf(ins.denivele_m * 100, 0)} cm sur ${nf(ins.longueur_m)} m` : ""} (NF EN 1825-2, § 7.3). À défaut, mesures contre les dépôts de graisse (annexe D).`,
      `Passage de la verticale à l'horizontale par deux coudes à 45° reliés par au moins 250 mm, puis une longueur droite d'au moins 10 fois le DN avant l'entrée : ${nf(ins.stabilisation_m)} m pour un DN ${ins.dnAmenee}${ins.dnAmeneeDefaut ? " (DN minimal du séparateur)" : ""} (§ 7.3).`,
      "Si le niveau d'eau dans le séparateur est sous le niveau de l'égout, relevage des eaux après le séparateur (§ 7.3).",
      `Ventilation : évent en prolongement de l'amenée, branchements de plus de 5 m ventilés, ventilation supplémentaire au plus près du séparateur si l'évent le plus proche est à plus de 10 m en amont (§ 7.4)${ins.distanceEvent_m != null ? ` ; évent le plus proche à ${nf(ins.distanceEvent_m)} m : ${ins.eventSupplementaire ? "ventilation supplémentaire nécessaire" : "pas de ventilation supplémentaire"}` : ""}.`
    ]);
    n.titre2("Entretien");
    n.puces(["Contrôle, vidange et nettoyage réguliers, au moins une fois par mois et de préférence tous les quinze jours sauf autre prescription, puis remplissage à l'eau claire (NF EN 1825-2, § 8).",
      "Évacuation des déchets selon la réglementation nationale et locale (§ 8). Le règlement d'assainissement peut fixer sa propre fréquence de vidange."]);

    if (r.controle) {
      n.titre1("Contrôle de la taille proposée");
      const c = r.controle;
      const L = [["Taille proposée", `${c.nombre > 1 ? c.nombre + " × " : ""}TN ${nf(c.tn)}`], ["Taille exigée", `${nf2(c.exige)}${P.controle.tnImposee > 0 && P.controle.tnImposee >= r.tnCalc ? " (imposée par la collectivité)" : " (calculée selon la norme)"}`], ["Verdict", c.conforme ? "**conforme**" : "**insuffisante**"]];
      if (c.debourbeur_l != null) L.push(["Débourbeur proposé", `${nf(c.debourbeur_l, 0)} l${c.nombre > 1 ? " par séparateur" : ""} pour ${nf(c.debourbeurExige_l, 0)} l demandés : ${c.debourbeurConforme ? "**conforme**" : "**insuffisant**"}`]);
      n.tableau(["Contrôle", "Valeur"], L, { largeurs: [35, 65] });
      if (!c.recommandee) n.note("Taille hors de la liste recommandée, mais admise (NF EN 1825-1, § 4).");
    }

    const pts = r.alertes.filter(x => x.niveau !== "info");
    if (pts.length || r.hypotheses.length) {
      n.titre1("Points d'attention et hypothèses");
      if (pts.length) n.puces(pts.map(x => remis(`${x.texte} (${x.ref})`)));
      if (r.hypotheses.length) n.puces(r.hypotheses.map(remis));
    }

    n.titre1("Conclusion");
    n.para(`${ret.nombre > 1 ? `On retient **${ret.nombre} séparateurs à graisses de taille nominale ${nf(ret.tn)}** en parallèle, chacun avec` : `Le séparateur à graisses retenu est de **${tailleTexte(ret).replace("TN", "taille nominale")}**, avec`} un débourbeur d'au moins **${nf(V.debourbeur_l, 0)} l**, un stockage des graisses d'au moins **${nf(V.stockage_l, 0)} l** et des tuyaux d'entrée et de sortie d'au moins **DN ${V.dnMin}**. Ces valeurs sont des minimums : le fabricant justifie la taille nominale de son produit (NF EN 1825-1, § 5.5.3) et l'indique sur sa plaque d'identification (§ 6).`);
    return n;
  }

  /* ------------------------------------------------------------------ fichiers, exemple, nouveau */
  function nomFichier(ext) { return ("Séparateur à graisses" + (P.affaire.projet ? " - " + P.affaire.projet : "") + ext).replace(/[\\/:*?"<>|]+/g, "_"); }
  function installer(p) { P = normaliser(p); construireTableau(); remplir(); maj(); }
  // Un fichier ouvert doit être un projet de cette calculette. Un fichier d'un autre outil (Eau froide...),
  // d'une version plus récente ou sans aucune donnée du projet est refusé : le projet en cours reste en place.
  const SECTIONS = ["etablissement", "appareils", "mesure", "conditions", "controle", "installation", "affaire"];
  function projetDuFichier(texte) {
    let d;
    try { d = JSON.parse(texte); } catch (e) { throw new Error("ce n'est pas un fichier JSON lisible."); }
    if (!d || typeof d !== "object" || Array.isArray(d)) throw new Error("ce n'est pas un projet de la Calculette Bac à graisse.");
    const [nomFormat, versionFormat] = [IA.FORMAT.replace(/ \d+$/, ""), Number(IA.FORMAT.split(" ").pop())];
    if (d.format != null) {
      const m = String(d.format).match(/^(.+) (\d+)$/);
      if (!m || m[1] !== nomFormat) throw new Error(`ce fichier vient d'un autre outil (format "${d.format}").`);
      if (Number(m[2]) > versionFormat) throw new Error(`il vient d'une version plus récente de la calculette (format "${d.format}").`);
    } else if (!SECTIONS.some(k => d[k] && typeof d[k] === "object")) throw new Error("ce n'est pas un projet de la Calculette Bac à graisse.");
    return d;
  }
  function brancherFichiers() {
    $("bEnregistrer").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({ format: IA.FORMAT }, P), null, 1)], { type: "application/json" }));
      a.download = nomFichier(".json"); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      message("Projet enregistré.");
    });
    $("bOuvrir").addEventListener("click", () => $("fichier").click());
    $("fichier").addEventListener("change", async () => {
      const f = $("fichier").files[0]; if (!f) return;
      try { installer(projetDuFichier(await f.text())); message("Projet ouvert."); }
      catch (e) { message(`${f.name} non ouvert : ${e.message} Le projet en cours est gardé.`); }
      $("fichier").value = "";
    });
    $("bExemple").addEventListener("click", () => { installer(IA.exemple()); message("Exemple chargé : restaurant d'entreprise de 1 200 repas (annexe C)."); });
    $("bNouveau").addEventListener("click", () => { if (!confirm("Repartir d'un projet vide ? Le projet en cours sera remplacé (pensez à l'enregistrer).")) return; installer(IA.projetVide()); });
    const note = () => { if (!R || !R.calcule) { message("Rien à mettre dans la note : saisir d'abord un débit."); return; } construireNote().ouvrir(); };
    $("bNote").addEventListener("click", note); $("bNote2").addEventListener("click", note);
  }

  /* ------------------------------------------------------------------ à propos */
  const APROPOS = {
    versions: [{ v: VERSION.v, date: VERSION.date, titre: "Passage jour / nuit animé", texte: "Le passage du thème clair au thème sombre s'ouvre en cercle depuis le bouton et le soleil et la lune se remplacent, comme dans la Bible technique. Le choix est désormais commun à tous les outils." },
      { v: "2", date: "2026-12-14", titre: "Boutons en icônes", texte: "En haut de la page, Ouvrir, Enregistrer, Synthèse et Note de calcul ne montrent plus que leur icône (le nom s'affiche au survol), le pilotage par une IA a sa propre icône, dont la couleur et la pastille disent l'état, et les boutons ne tournent plus au survol." },
      { v: "1", date: "2026-11-29", titre: "Première version", texte: "Débit par l'établissement, par les équipements ou mesuré ; facteurs ft, fd, fr ; taille nominale, débourbeur, stockage des graisses, DN minimal ; installation ; contrôle d'une taille imposée ou proposée ; coupe cotée ; note de calcul B27 ; pilotage par une IA." }],
    outil: [["Textes", "NF EN 1825-2 (novembre 2002), NF EN 1825-1 (décembre 2004)"], ["Tests", "les dix exemples de l'annexe C de la NF EN 1825-2"]],
    methode: `<p><b>Débit de pointe Qs</b> (NF EN 1825-2, § 6.2.1) : par le type d'établissement (annexe A.2 : Qs = V × F / (3 600 × t), V = repas × eau par repas, ou viande traitée × eau par kg), par les équipements raccordés (annexe A.1 : Qs = Σ n × q × Z(n)) ou par une mesure. Quand plusieurs méthodes sont renseignées, la plus forte est retenue, comme le recommande la norme quand le choix est incertain.</p>
<p><b>Taille nominale</b> (§ 6.1) : TN = Qs × ft × fd × fr, puis la taille recommandée immédiatement supérieure (1, 2, 4, 7, 10, 15, 20, 25 : NF EN 1825-1, § 4). Au-delà de 25, plusieurs séparateurs de même taille en parallèle (§ 5). Une taille imposée par la collectivité prime sur la méthode de la norme ; plus grande, elle est retenue ; plus petite, le calcul est gardé et l'écart signalé.</p>
<p><b>Volumes</b> : débourbeur d'au moins 100 × TN litres, 200 × TN recommandés pour les abattoirs et la préparation de viande (§ 6.4) ; stockage des graisses d'au moins 40 × TN litres et DN minimal des tuyaux (NF EN 1825-1, § 5.3.8 et tableau 1).</p>
<p><b>Exemples de la norme</b> : l'exemple 8 de l'annexe C (restaurant de 400 repas en 15,5 h) imprime Qs = 3,43 l/s, alors que sa formule donne 3,05 l/s, d'où TN 4 et non TN 7 ; l'exemple 2 contient deux produits erronés, sans effet sur sa taille. L'outil applique les formules.</p>`,
    sources: [["NF EN 1825-2", "novembre 2002, § 1 à 8, annexes A, B et C (lue le 2026-11-29)"], ["NF EN 1825-1", "décembre 2004, § 1, 3.10, 4, 5.3 et 5.5"], ["NF EN 16933-2", "septembre 2017, § 10.5.3"], ["Coupe", "dessin de la fiche Bac à graisses de la Bible technique B27"]]
  };

  /* ------------------------------------------------------------------ démarrage */
  function demarrer() {
    CHARTE.poserIcones();
    CHARTE.initTheme();
    construireChamps();
    P = normaliser(lireSauvegarde());
    construireTableau();
    brancherChamps();
    brancherFichiers();
    remplir();
    CHARTE.initOnglets("calculette_bag_onglet");
    CHARTE.initAide(AIDES);
    CHARTE.initModales({ apropos: APROPOS, synthese });
    maj();
    IA.brancherPage({ cle: CLE, projet: () => P, resultat: () => R, installer, pret: () => !!(R && R.calcule),
      affaire: champs => { Object.assign(P.affaire, champs); if (champs.projet != null) P.projet = P.affaire.projet; remplir(); sauver(); }, note: construireNote });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();
})();
