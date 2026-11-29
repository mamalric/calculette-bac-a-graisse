/* Calculette Bac à graisse : pilotage par une IA, selon la convention commune des calculettes B27
   ("b27-outil 1", prototypée sur les Calculettes Eau froide et décrite dans leur docs/pilotage-ia.md).
   Ce fichier décrit les outils (nom, rôle, schéma JSON des entrées), complète un projet saisi par
   un agent (valeurs par défaut listées dans completions), lance le moteur et rend un résumé fait
   pour être lu par un agent : conformité, valeurs en unités explicites, alertes qui citent le texte.
   Aucune dépendance, aucun accès au DOM hors de brancherPage et de l'action note : le même fichier
   sert à la page (window.B27_IA, exposé en window.B27 et en WebMCP), au serveur MCP
   (src/mcp_serveur.js), à la description publiée (b27-outil.json) et aux tests (Node). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const E = (racine && racine.EN1825) || (enNode ? require("./en1825.js") : null);

  const CONVENTION = "b27-outil 1";
  const OUTIL = {
    id: "calculette-bac-a-graisse",
    nom: "Calculette Bac à graisse",
    version: "1",
    url: "https://mamalric.github.io/calculette-bac-a-graisse/",
    description: "Taille nominale d'un séparateur à graisses (bac à graisse) de cuisine professionnelle, de restauration collective ou de préparation de viande selon la NF EN 1825-2 (novembre 2002), § 6 et annexe A ; volumes du débourbeur et du stockage des graisses, diamètres minimaux selon la NF EN 1825-1 (décembre 2004) ; prescriptions d'installation (§ 7) et contrôle d'une taille proposée ou imposée.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note. La collectivité peut imposer sa propre méthode dans son règlement d'assainissement (NF EN 1825-2, § 6.1)."
  };

  const arr = (x, d = 3) => x == null || !isFinite(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));
  const FORMAT = "calculette-bac-a-graisse 1";

  /* ------------------------------------------------------------------ projet par défaut */
  function projetVide() {
    return {
      format: FORMAT,
      etablissement: { actif: true, type: "restaurant", repas: null, heures: null, volumeJour: null, gvSemaine: null, joursSemaine: 5, viandeJour: null, volumeSupplementaire: null },
      appareils: { actif: false, lignes: [] },
      mesure: { actif: false, qs: null },
      conditions: { chaud: false, densite: "cuisine", fd: null, detergents: "oui", fr: null, emulsions: false, debourbeurRenforce: false },
      controle: { tnImposee: null, tnProposee: null, nombreProposes: 1, debourbeurPropose: null },
      installation: { implantation: "interieur", longueurAmenee: null, dnAmenee: null, distanceEvent: null },
      affaire: {}
    };
  }

  // Exemples 1 et 6 de l'annexe C de la NF EN 1825-2 réunis : une cuisine de restaurant d'entreprise.
  function exemple() {
    const p = projetVide();
    p.projet = "Exemple : restaurant d'entreprise (NF EN 1825-2, annexe C, exemples 1 et 6)";
    p.etablissement = Object.assign(p.etablissement, { actif: true, type: "cantine", repas: 1200, heures: 8 });
    p.appareils = { actif: true, lignes: [{ m: 1, n: 2 }, { m: 2, n: 1 }, { m: 5, n: 2 }, { m: 9, n: 1 }, { m: 10, n: 1 }] };
    p.installation = Object.assign(p.installation, { longueurAmenee: 12, distanceEvent: 6 });
    return p;
  }

  /* ------------------------------------------------------------------ schéma de l'entrée */
  function schemaProjet() {
    const num = (d, extra) => Object.assign({ type: ["number", "null"], description: d }, extra || {});
    return {
      type: "object",
      description: "Projet de séparateur à graisses. Au moins une méthode de débit active (etablissement, appareils ou mesure) ; avec plusieurs, le plus fort des débits est retenu (NF EN 1825-2, § 6.2.1).",
      properties: {
        projet: { type: "string", description: "Nom de l'opération (facultatif)." },
        etablissement: { type: "object", description: "Débit d'après le type d'établissement, annexe A.2 : Qs = V × F / (3 600 × t).", properties: {
          actif: { type: "boolean", description: "Méthode prise en compte." },
          type: { type: "string", enum: E ? Object.keys(E.ETABLISSEMENTS) : [], description: "hotel (100 l par repas, F 5), restaurant (50 l, F 8,5), hopital (20 l, F 13), cuisine24h (cuisine professionnelle 24 h sur 24 : 10 l, F 22), cantine (cantine d'usine et de bureau : 5 l, F 20), viande (préparation de viande, boucherie : tableaux A.4 et A.5). Tableaux A.3 et A.5." },
          repas: num("Nombre de repas par jour M (sauf viande)."),
          heures: num("Durée moyenne de fonctionnement par jour t, en heures (de 0 à 24)."),
          volumeJour: num("Volume d'eaux usées mesuré par jour V, en litres : remplace le calcul M × Vm (annexe A.2.2.1). Facultatif."),
          gvSemaine: num("Viande : gros bétail traité par semaine, en GV (1 GV = 1 vache ou 2,5 porcs) ; fixe la classe du tableau A.4 (5, 10 ou 40 GV au plus)."),
          joursSemaine: num("Viande : jours de production par semaine (5 par défaut, comme l'exemple 10 de l'annexe C)."),
          viandeJour: num("Viande : produits à base de viande par jour Mp, en kg ; à défaut 100 kg par GV."),
          volumeSupplementaire: num("Viande : volume d'eaux usées supplémentaire par jour (vente, snack, services), en litres, à ajouter (annexe A.2.2.2).")
        } },
        appareils: { type: "object", description: "Débit d'après les équipements, annexe A.1 : Qs = somme de n × q × Z(n) par type d'équipement.", properties: {
          actif: { type: "boolean" },
          lignes: { type: "array", items: { type: "object", properties: {
            m: { type: ["integer", "null"], description: "Numéro de l'équipement dans les tableaux A.1 et A.2 (1 à 17, voir bac_graisse_catalogue). Absent pour un autre équipement." },
            n: { type: "integer", minimum: 0, description: "Nombre d'éléments de ce type." },
            q: num("Débit du fabricant en l/s, s'il diffère du tableau (note de l'annexe A.1) ; obligatoire pour un autre équipement."),
            z: num("Autre équipement seulement : facteur de fréquence Z donné par le fabricant ou par des essais."),
            nom: { type: "string", description: "Autre équipement seulement : son nom." }
          } } }
        } },
        mesure: { type: "object", description: "Débit maximum mesuré (§ 6.2.1 a).", properties: { actif: { type: "boolean" }, qs: num("Débit maximum en l/s.") } },
        conditions: { type: "object", description: "Facteurs du § 6.2.", properties: {
          chaud: { type: "boolean", description: "Eaux à plus de 60 °C à l'entrée, toujours ou occasionnellement : ft = 1,3 (tableau 1) ; sinon 1,0." },
          densite: { type: "string", enum: ["cuisine", "dense", "autre"], description: "cuisine : fd = 1,0 (cuisines, abattoirs, viande, poisson) ; dense : graisse de plus de 0,94 g/cm³, fd = 1,5 ; autre : valeur fd lue sur la figure 1 (§ 6.2.3)." },
          fd: num("Facteur de densité lu sur la figure 1 quand densite = autre."),
          detergents: { type: "string", enum: ["jamais", "oui", "special"], description: "Détergents et produits de rinçage (tableau 2) : jamais, fr = 1,0 ; oui (occasionnellement ou toujours), 1,3 ; special (hôpitaux par exemple), au moins 1,5." },
          fr: num("Cas spécial : valeur de fr, au moins 1,5."),
          emulsions: { type: "boolean", description: "Graisses en grande partie émulsionnées (laiterie, fromagerie, poisson, vente avec lave-vaisselle seul) : alerte du § 4." },
          debourbeurRenforce: { type: "boolean", description: "Débourbeur de 200 × TN litres recommandé (abattoirs, préparation de viande, § 6.4) ; vrai d'office pour le type viande." }
        } },
        controle: { type: "object", description: "Tailles à contrôler (VISA).", properties: {
          tnImposee: num("Taille nominale imposée par la collectivité (règlement d'assainissement)."),
          tnProposee: num("Taille nominale proposée par l'entreprise ou le fabricant."),
          nombreProposes: num("Nombre de séparateurs proposés en parallèle (1 par défaut)."),
          debourbeurPropose: num("Volume du débourbeur proposé, en litres.")
        } },
        installation: { type: "object", description: "Raccordement (§ 7.3 et 7.4).", properties: {
          implantation: { type: "string", enum: ["interieur", "exterieur"], description: "Dans le bâtiment (couvercles étanches aux odeurs) ou à l'extérieur." },
          longueurAmenee: num("Longueur de la canalisation d'amenée en pente, en m (dénivelé à 2 %)."),
          dnAmenee: num("DN de la canalisation d'amenée ; à défaut le DN minimal du séparateur."),
          distanceEvent: num("Distance de l'évent le plus proche en amont du séparateur, en m (plus de 10 m : ventilation supplémentaire).")
        } },
        affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde de la note (projet, lieu, phase, numero, reference, date, indice, moa, archi, etabli, verifie...)." }
      }
    };
  }

  /* ------------------------------------------------------------------ complétion d'une entrée */
  function completer(entree) {
    const erreurs = [], ajouts = [];
    // { projet: {...} } (forme de l'entrée des outils) est accepté aussi par les raccourcis B27.calculer et B27.charger
    if (entree && typeof entree === "object" && entree.projet && typeof entree.projet === "object") entree = entree.projet;
    if (!entree || typeof entree !== "object") return { projet: null, erreurs: ["projet manquant : un objet est attendu (voir bac_graisse_exemple)."], ajouts };
    const p = projetVide(), e = copie(entree);
    const fusion = (cle) => { if (e[cle] && typeof e[cle] === "object") Object.assign(p[cle], e[cle]); };
    ["etablissement", "mesure", "conditions", "controle", "installation", "affaire"].forEach(fusion);
    if (e.appareils && typeof e.appareils === "object") p.appareils = { actif: e.appareils.actif, lignes: Array.isArray(e.appareils.lignes) ? e.appareils.lignes : [] };
    if (e.projet) p.projet = e.projet;
    if (e.format) p.format = e.format;
    const et = e.etablissement || {}, ap = e.appareils || {}, me = e.mesure || {}, co = e.conditions || {};
    // méthodes actives : déduites des données quand actif n'est pas dit
    if (et.actif == null) { p.etablissement.actif = !!(et.repas || et.volumeJour || et.gvSemaine); if (p.etablissement.actif) ajouts.push("etablissement.actif = true (données de l'établissement présentes)."); }
    if (ap.actif == null) { p.appareils.actif = p.appareils.lignes.length > 0; if (p.appareils.actif) ajouts.push("appareils.actif = true (équipements présents)."); }
    if (me.actif == null) { p.mesure.actif = me.qs > 0; if (p.mesure.actif) ajouts.push("mesure.actif = true (débit mesuré présent)."); }
    if (E && p.etablissement.actif && !E.ETABLISSEMENTS[p.etablissement.type]) erreurs.push(`etablissement.type inconnu : ${p.etablissement.type}. Valeurs admises : ${Object.keys(E.ETABLISSEMENTS).join(", ")}.`);
    if (E) for (const l of p.appareils.lignes) if (l.m != null && !E.EQUIPEMENTS.some(x => x.m === Number(l.m))) erreurs.push(`appareils : équipement m = ${l.m} inconnu. Numéros admis : 1 à 17 (bac_graisse_catalogue).`);
    if (et.type == null && p.etablissement.actif) ajouts.push("etablissement.type = restaurant (valeur par défaut) : à confirmer.");
    if (p.etablissement.type === "viande" && p.etablissement.actif) {
      if (et.joursSemaine == null) ajouts.push("etablissement.joursSemaine = 5 (comme l'exemple 10 de l'annexe C).");
      if (co.debourbeurRenforce == null) { p.conditions.debourbeurRenforce = true; ajouts.push("conditions.debourbeurRenforce = true : débourbeur de 200 × TN litres recommandé pour la préparation de viande (§ 6.4)."); }
    }
    if (co.chaud == null) ajouts.push("conditions.chaud = false (eaux à 60 °C au plus, ft = 1,0) : à confirmer, un lave-vaisselle qui rejette directement son eau de rinçage peut dépasser 60 °C.");
    if (co.densite == null) ajouts.push("conditions.densite = cuisine (fd = 1,0, § 6.2.3).");
    if (co.detergents == null) {
      if (p.etablissement.actif && p.etablissement.type === "hopital") { p.conditions.detergents = "special"; ajouts.push("conditions.detergents = special (fr = 1,5) : cas spécial des hôpitaux (tableau 2), comme les exemples 2 et 9 de l'annexe C."); }
      else ajouts.push("conditions.detergents = oui (fr = 1,3) : détergents employés, cas courant d'une cuisine ; à confirmer.");
    }
    return { projet: p, erreurs, ajouts };
  }

  /* ------------------------------------------------------------------ résumé pour un agent */
  const NOMS_METHODES = { etablissement: "type d'établissement (annexe A.2)", appareils: "équipements (annexe A.1)", mesure: "mesure" };
  function resumer(p, r, c) {
    c = c || { erreurs: [], ajouts: [] };
    const erreurs = [...(c.erreurs || []), ...(r ? r.erreurs : [])];
    if (!r || !r.calcule) return { conforme: false, verdict: "Calcul impossible : projet invalide ou incomplet.", erreurs, completions: c.ajouts || [], texte_reference: E ? E.SOURCE : "" };
    const hautes = r.alertes.filter(a => a.niveau === "haute");
    const ret = r.retenu;
    const taille = `${ret.nombre > 1 ? ret.nombre + " séparateurs de " : "séparateur de "}TN ${ret.tn}`;
    const nf = (x, d) => Number(arr(x, d)).toLocaleString("fr-FR");
    let verdict = `${taille[0].toUpperCase() + taille.slice(1)} (taille calculée ${nf(r.tnCalc, 2)} pour Qs = ${nf(r.qs, 2)} l/s, par ${NOMS_METHODES[r.qsMethode]}), débourbeur d'au moins ${nf(r.volumes.debourbeur_l, 0)} l${ret.nombre > 1 ? " par séparateur" : ""}, tuyaux d'au moins DN ${r.volumes.dnMin}.`;
    if (r.controle) verdict += " " + r.controle.texte;
    const out = {
      conforme: erreurs.length === 0 && hautes.length === 0 && (!r.controle || r.controle.conforme),
      verdict,
      texte_reference: E.SOURCE,
      debit: {
        qs_ls: arr(r.qs), methode_retenue: r.qsMethode,
        par_methode: Object.fromEntries(r.qsCandidats.map(x => [x.methode, arr(x.qs)])),
        ...(r.methodes.etablissement && r.methodes.etablissement.qs ? { etablissement: { type: r.methodes.etablissement.type, v_l_jour: arr(r.methodes.etablissement.V, 1), f: r.methodes.etablissement.F, t_h: r.methodes.etablissement.t, ...(r.methodes.etablissement.detail || {}) } } : {}),
        ...(r.methodes.appareils && r.methodes.appareils.qs ? { appareils: r.methodes.appareils.lignes.map(l => ({ m: l.m, nom: l.nom, n: l.n, q_ls: l.q, z: l.z, nqz_ls: arr(l.qnz) })) } : {})
      },
      facteurs: { ft: r.facteurs.ft, fd: r.facteurs.fd, fr: r.facteurs.fr },
      tn_calculee: arr(r.tnCalc, 2),
      tn_norme: { nombre: r.norme.nombre, tn: r.norme.tn },
      tn_retenue: { nombre: ret.nombre, tn: ret.tn, origine: ret.origine },
      debourbeur_min_l: Math.round(r.volumes.debourbeur_l), debourbeur_coefficient: r.volumes.debourbeurCoef,
      stockage_graisses_min_l: Math.round(r.volumes.stockage_l),
      dn_min_entree_sortie: r.volumes.dnMin,
      ...(ret.nombre > 1 ? { note_volumes: `Débourbeur, stockage des graisses et DN valent pour chacun des ${ret.nombre} séparateurs en parallèle (NF EN 1825-2, § 5 et 6.4).` } : {}),
      ...(r.volumes.chambre ? { chambre_construction_tableau2: { surface_m2: arr(r.volumes.chambre.surface_m2, 2), volume_m3: arr(r.volumes.chambre.volume_m3, 2), stockage_m3: arr(r.volumes.chambre.stockage_m3, 2) } } : {}),
      installation: { pente_min: "2 %", denivele_min_m: arr(r.installation.denivele_m, 2), dn_amenee: r.installation.dnAmenee, longueur_stabilisation_min_m: arr(r.installation.stabilisation_m, 2), ventilation_supplementaire: r.installation.eventSupplementaire, vidange: "au moins une fois par mois, de préférence tous les quinze jours, sauf autre prescription (§ 8)" },
      ...(r.controle ? { controle: { conforme: r.controle.conforme, tn_proposee: r.controle.tn, nombre: r.controle.nombre, exige: arr(r.controle.exige, 2), ...(r.controle.debourbeur_l != null ? { debourbeur_l: r.controle.debourbeur_l, debourbeur_exige_l: r.controle.debourbeurExige_l, debourbeur_conforme: r.controle.debourbeurConforme } : {}), texte: r.controle.texte } } : {}),
      alertes: r.alertes.map(a => ({ niveau: a.niveau, texte: a.texte, ref: a.ref })),
      hypotheses: r.hypotheses,
      erreurs,
      completions: c.ajouts || []
    };
    return out;
  }

  function calculer(entree) {
    if (!E) throw new Error("Moteur NF EN 1825 absent (src/en1825.js).");
    const c = completer(entree);
    if (!c.projet) return { projet: null, resultat: null, resume: resumer(null, null, c) };
    const r = c.erreurs.length ? null : E.calculer(c.projet);
    return { projet: c.projet, resultat: r, resume: resumer(c.projet, r, c) };
  }

  /* ------------------------------------------------------------------ catalogue */
  function catalogue() {
    return {
      texte_reference: E.SOURCE,
      equipements: E.EQUIPEMENTS.map(x => ({ m: x.m, nom: x.nom, q_ls: x.q, z_selon_n: x.lv ? E.Z_LAVE_VAISSELLE.slice(1) : E.Z_COURANT.slice(1), tableau: x.puisage ? "A.2" : "A.1" })),
      z_note: "z_selon_n donne Z pour n = 1, 2, 3, 4 et 5 ou plus (tableaux A.1 et A.2).",
      etablissements: Object.entries(E.ETABLISSEMENTS).map(([id, t]) => t.viande ? { id, nom: t.nom, classes: E.VIANDE.map(v => ({ classe: v.classe, nom: v.nom, vp_l_kg: v.vp, f: v.f })), kg_par_gv_defaut: E.KG_PAR_GV } : { id, nom: t.nom, vm_l_repas: t.vm, f: t.f }),
      tailles_recommandees: E.TAILLES,
      facteurs: { ft: { jusqu_a_60C: 1.0, au_dela_de_60C: 1.3 }, fd: { cuisine: 1.0, au_dela_de_0_94: 1.5 }, fr: { jamais: 1.0, oui: 1.3, special_min: 1.5 } },
      debourbeur_l_par_tn: E.DEBOURBEUR, stockage_graisses_l_par_tn: E.STOCKAGE_PAR_TN,
      dn_min: E.DN_MIN.map(d => ({ jusqu_a_tn: d.tnMax, dn: d.dn })),
      installation: { pente_amont_min: "2 %", stabilisation: "10 × DN", event_max_m: E.EVENT_MAX_M }
    };
  }

  /* ------------------------------------------------------------------ outils */
  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    return [
      { name: "bac_graisse_catalogue", title: "Catalogue des équipements et des établissements", lieu: "partout", lecture: true,
        description: "Rend les équipements de cuisine (numéro m, débit q et facteur Z(n) des tableaux A.1 et A.2), les types d'établissement (eau par repas et pic de débit, tableaux A.3 à A.5), les tailles recommandées, les facteurs et les minimums de la NF EN 1825-1. À lire avant de saisir un projet.",
        inputSchema: sansEntree, executer: () => catalogue() },
      { name: "bac_graisse_exemple", title: "Exemple de projet", lieu: "partout", lecture: true,
        description: "Rend un projet complet (restaurant d'entreprise de 1 200 repas, avec ses équipements : exemples 1 et 6 de l'annexe C de la NF EN 1825-2) au format attendu par bac_graisse_calculer : modèle à recopier.",
        inputSchema: sansEntree, executer: () => exemple() },
      { name: "bac_graisse_calculer", title: "Calculer la taille d'un séparateur à graisses (NF EN 1825-2)", lieu: "partout", lecture: true,
        description: "Calcule le débit de pointe Qs (type d'établissement, équipements ou mesure, le plus fort étant retenu), la taille nominale TN = Qs × ft × fd × fr et la taille recommandée immédiatement supérieure (NF EN 1825-2, § 6), le volume du débourbeur, le stockage des graisses et le DN minimal (NF EN 1825-1), les prescriptions d'installation, et contrôle une taille imposée ou proposée. Rend conforme, verdict, alertes citées, hypothèses et completions. Ne modifie rien.",
        inputSchema: { type: "object", required: ["projet"], properties: { projet: schemaProjet() } }, executer: a => calculer(a && a.projet).resume }
    ];
  }
  function outilsPage() {
    return [
      { name: "bac_graisse_lire", title: "Lire le projet de la page", lieu: "page", lecture: true,
        description: "Rend le projet affiché dans la page (celui que l'utilisateur a saisi) et le résumé de son calcul.", inputSchema: sansEntree },
      { name: "bac_graisse_charger", title: "Charger un projet dans la page", lieu: "page", lecture: false,
        description: "Remplace le projet de la page par celui donné, recalcule et rend le résumé. Le projet remplacé reste récupérable par bac_graisse_restaurer.",
        inputSchema: { type: "object", required: ["projet"], properties: { projet: schemaProjet() } } },
      { name: "bac_graisse_restaurer", title: "Restaurer le projet d'avant", lieu: "page", lecture: false,
        description: "Remet dans la page le projet qu'avait remplacé le dernier bac_graisse_charger.", inputSchema: sansEntree },
      { name: "bac_graisse_note", title: "Note de calcul du séparateur à graisses", lieu: "page", lecture: true,
        description: "Produit la note de calcul à la charte B27 (page de garde, données, débit, taille, volumes, coupe cotée, installation, contrôle) pour le projet de la page, à imprimer en PDF depuis le navigateur. Option affaire : champs de la page de garde (projet, lieu, phase, numero, reference, date, indice, moa, moaAdresse, archi, archiAdresse, etabli, verifie). L'indice ne change qu'à une nouvelle diffusion.",
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre (ils restent enregistrés dans la page)." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : nouvel onglet (fichier si le navigateur bloque la fenêtre) ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre, nom de fichier et sommaire seulement." } } } }
    ];
  }
  const publie = o => ({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema, lieu: o.lieu, annotations: { readOnlyHint: o.lecture, ...(o.lecture ? {} : { destructiveHint: false }), idempotentHint: true, openWorldHint: false } });

  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [{ url: OUTIL.url, titre: "Séparateur à graisses", api: "window.B27", webmcp: true }],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul et résumé" },
        { fichier: "src/en1825.js", global: "EN1825", node: "require('./src/en1825.js')", role: "moteur NF EN 1825-2 et NF EN 1825-1" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: ["2026-07-28", "2025-11-25"] },
      outils: [...outils().map(publie), ...outilsPage().map(publie)]
    };
  }

  /* ------------------------------------------------------------------ actions de la page
     page fournit : projet(), resultat(), installer(p), pret(), affaire(champs), note() (NoteB27), cle. */
  function actionsPage(page) {
    const AVANT = page.cle + "_avant_ia";
    const courant = c => resumer(page.projet(), page.resultat(), c);
    const garder = () => { try { localStorage.setItem(AVANT, JSON.stringify(page.projet())); } catch (e) { /* stockage indisponible */ } };
    return {
      lire: () => ({ projet: copie(page.projet()), resume: courant() }),
      charger: ({ projet } = {}) => {
        const c = completer(projet);
        if (!c.projet || c.erreurs.length) return { ok: false, erreurs: c.erreurs, completions: c.ajouts };
        garder();
        page.installer(c.projet);
        return { ok: true, resume: courant(c) };
      },
      restaurer: () => {
        let p = null;
        try { p = JSON.parse(localStorage.getItem(AVANT) || "null"); } catch (e) { p = null; }
        if (!p || typeof p !== "object") return { ok: false, erreurs: ["Aucun projet à restaurer."] };
        garder();
        page.installer(p);
        return { ok: true, resume: courant() };
      },
      note: (o = {}) => {
        if (!page.pret()) return { ok: false, erreurs: ["Rien à mettre dans la note : le calcul n'aboutit pas (voir bac_graisse_lire)."] };
        if (o.affaire && typeof o.affaire === "object") page.affaire(o.affaire);
        const n = page.note(), html = n.html(), sortie = o.sortie || "ouvrir";
        const fichier = ((n.numero ? "NDC " + n.numero + " - " : "") + n.titre + " - IND " + ((n.a && n.a.indice) || "0") + ".html").replace(/[\\/:*?"<>|]+/g, "_");
        if (sortie === "ouvrir") n.ouvrir();
        else if (sortie === "telecharger") {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = fichier;
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        return { ok: true, sortie, titre: n.titre, fichier, octets: html.length, sommaire: (n.toc || []).map(t => t[2]), ...(sortie === "html" ? { html } : {}) };
      }
    };
  }

  /* ------------------------------------------------------------------ dans la page
     Pose window.B27 (même interface sur toutes les calculettes B27) et déclare les outils en
     WebMCP quand le navigateur le propose (document.modelContext ou navigator.modelContext). */
  function brancherPage(page) {
    const actions = actionsPage(page);
    const liste = [...outils(), ...outilsPage().map(o => ({ ...o, executer: actions[o.name.replace("bac_graisse_", "")] }))];
    const parNom = Object.fromEntries(liste.map(o => [o.name, o]));
    const appeler = async (nom, entree) => {
      const o = parNom[nom];
      if (!o) throw new Error(`Outil ${nom} inconnu ici. Outils de la page : ${liste.map(x => x.name).join(", ")}.`);
      return o.executer(entree || {});
    };
    racine.B27 = {
      convention: CONVENTION, outil: OUTIL,
      aide: `Calculette pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un ; raccourcis B27.exemple(), B27.calculer(projet), B27.charger(projet), B27.lire(), B27.restaurer(), B27.note(). Description complète : B27.decrire() ou ${OUTIL.url}b27-outil.json.`,
      decrire: description,
      outils: () => liste.map(publie),
      appeler, catalogue, exemple,
      calculer: projet => calculer(projet).resume,
      lire: () => actions.lire({}),
      charger: projet => actions.charger({ projet }),
      restaurer: () => actions.restaurer({}),
      note: options => actions.note(options || {})
    };
    const mc = (typeof document !== "undefined" && document.modelContext) || (typeof navigator !== "undefined" && navigator.modelContext);
    let declares = 0;
    if (mc && typeof mc.registerTool === "function") for (const o of liste) {
      try {
        mc.registerTool({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema,
          annotations: { readOnlyHint: o.lecture }, execute: async entree => appeler(o.name, entree) });
        declares++;
      } catch (e) { /* outil déjà déclaré, ou interface différente : window.B27 reste disponible */ }
    }
    racine.B27.webmcp = declares;
    return racine.B27;
  }

  const API = { CONVENTION, OUTIL, FORMAT, projetVide, exemple, schemaProjet, completer, resumer, calculer, catalogue, outils, outilsPage, publie, description, actionsPage, brancherPage };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);
