/* Coupe du séparateur à graisses, cotée avec les résultats du calcul.
   Dessin repris de la fiche "Bac à graisses" de la Bible technique (schéma graisses, 6 novembre 2026),
   sans animation : cuisine, amenée en pente, débourbeur, séparateur, cloison, sortie, regard de
   prélèvement, ventilation et conduite d'aspiration. Couleurs par variables CSS (thème de la page),
   avec des valeurs de repli claires pour la note de calcul. Global COUPE. */
(function (racine) {
  "use strict";
  const V = (nom, repli) => `var(--${nom},${repli})`;
  const C = {
    encre: V("encre", "#1e2220"), encre2: V("encre-2", "#525754"), discret: V("discret", "#676e69"),
    carte: V("papier", "#ffffff"), paroi: V("s-paroi", "#d9ddd2"), hachure: V("s-hachure", "#a7b097"),
    gaine: V("s-gaine", "#eef1e9"), gaineBord: V("s-gaine-bord", "#5f6a52"), eau: V("s-air", "#2f7f92"),
    gras: V("s-chaud", "#d9480f"), cote: V("primaire-encre", "#4c6a19")
  };
  const STYLE = `.cp-t{fill:${C.encre2};font-size:14px}.cp-p{fill:${C.discret};font-size:13px}.cp-b{fill:${C.encre};font-size:15px;font-weight:700}`
    + `.cp-tt{fill:${C.discret};font-size:13px;font-weight:700;letter-spacing:1.5px}.cp-c{fill:${C.cote};font-size:14px;font-weight:700}`
    + `.cp-tube{fill:none;stroke:${C.gaineBord};stroke-width:14;stroke-linejoin:round}.cp-tube-in{fill:none;stroke:${C.gaine};stroke-width:9;stroke-linejoin:round}`
    + `.cp-eau{fill:none;stroke:${C.eau};stroke-width:3.5;stroke-linecap:round;stroke-dasharray:9 12}`
    + `.cp-corps{fill:${C.gaine};stroke:${C.encre2};stroke-width:3}.cp-cloison{fill:${C.paroi};stroke:${C.encre2};stroke-width:1.5}`
    + `text{font-family:Inter,"Segoe UI",Calibri,Arial,sans-serif}`;

  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const tx = (x, y, s, cls, ancre) => `<text class="${cls || "cp-t"}" x="${x}" y="${y}"${ancre ? ` text-anchor="${ancre}"` : ""}>${esc(s)}</text>`;
  const tube = d => `<path class="cp-tube" d="${d}"/><path class="cp-tube-in" d="${d}"/>`;
  const nb = (x, d) => Number(x).toLocaleString("fr-FR", { maximumFractionDigits: d == null ? 2 : d });

  /* r : résultat de EN1825.calculer (ou null pour un dessin sans valeurs). */
  function svg(r) {
    const ok = r && r.calcule;
    const tn = ok ? r.retenu.tn : null, k = ok ? r.retenu.nombre : 1;
    const dn = ok ? r.volumes.dnMin : null;
    const dnA = ok ? r.installation.dnAmenee : null;
    const stab = ok && r.installation.stabilisation_m ? nb(r.installation.stabilisation_m) : null;
    return `<svg viewBox="0 0 900 420" role="img" xmlns="http://www.w3.org/2000/svg" aria-label="Coupe du séparateur à graisses : cuisine, amenée en pente, débourbeur, séparateur, cloison, sortie vers l'égout, ventilation et conduite d'aspiration${ok ? `, taille nominale ${tn}` : ""}">`
      + `<style>${STYLE}</style>`
      + tx(105, 30, "CUISINE", "cp-tt", "middle") + tx(520, 30, "SÉPARATEUR" + (k > 1 ? ` (× ${k} EN PARALLÈLE)` : ""), "cp-tt", "middle") + tx(845, 180, "VERS L'ÉGOUT", "cp-tt", "middle")
      // plonge et lave-vaisselle
      + `<path d="M100 80V58h26v10" fill="none" stroke="${C.encre2}" stroke-width="4" stroke-linecap="round"/>`
      + `<path d="M40 80h130v8q0 30-30 30H70q-30 0-30-30z" fill="${C.carte}" stroke="${C.encre2}" stroke-width="2.5"/>` + tx(105, 104, "plonge", "cp-p", "middle")
      + `<rect x="40" y="142" width="130" height="96" rx="4" fill="${C.carte}" stroke="${C.encre2}" stroke-width="2.5"/>`
      + `<path d="M50 160h110M60 150h20" stroke="${C.encre2}" stroke-width="2"/>` + tx(105, 200, "lave-", "cp-p", "middle") + tx(105, 217, "vaisselle", "cp-p", "middle")
      // amenée : descente, deux coudes, puis tronçon droit en pente jusqu'à l'entrée
      + tube("M150 118V132H196M170 160H196M196 104V176L340 196") + `<path class="cp-eau" d="M196 108V176L340 196"/>`
      + `<path d="M232 214l70 10v-10z" fill="none" stroke="${C.discret}" stroke-width="1.5"/>`
      + tx(266, 242, "pente ≥ 2 %", "cp-c", "middle")
      + (dnA ? tx(270, 160, `DN ${dnA}`, "cp-c", "middle") : tx(270, 160, "amenée", "cp-p", "middle"))
      + (stab ? tx(266, 262, `droit ≥ ${stab} m`, "cp-p", "middle") : "")
      // cuve
      + `<rect class="cp-corps" x="340" y="160" width="360" height="190" rx="10"/>`
      + `<rect x="376" y="150" width="50" height="12" rx="2" fill="${C.gaineBord}"/><rect x="566" y="150" width="50" height="12" rx="2" fill="${C.gaineBord}"/>`
      + `<rect x="343" y="212" width="354" height="135" fill="${C.eau}" fill-opacity=".18"/><path d="M343 212H697" stroke="${C.eau}" stroke-width="2"/>`
      + `<rect x="476" y="184" width="164" height="28" fill="${C.gras}" fill-opacity=".55"/><rect x="345" y="206" width="120" height="6" fill="${C.gras}" fill-opacity=".55"/>`
      + `<path d="M343 347V328Q400 314 463 330V347Z" fill="${C.hachure}"/>`
      + tube("M330 196H370V246") + `<path class="cp-eau" d="M372 248C392 272 440 300 474 292C520 282 600 300 660 296C676 290 684 250 690 222"/>`
      + `<rect class="cp-cloison" x="466" y="160" width="8" height="110"/><rect class="cp-cloison" x="466" y="316" width="8" height="34"/>`
      + `<rect class="cp-cloison" x="640" y="160" width="8" height="130"/>`
      + tx(605, 203, "graisses", "cp-t", "middle") + (ok ? tx(605, 234, `≥ ${nb(r.volumes.stockage_l, 0)} l`, "cp-c", "middle") : "")
      // sortie et regard de prélèvement
      + tube("M690 218H790") + `<path class="cp-eau" d="M692 218H790"/>`
      + `<rect x="790" y="196" width="40" height="64" fill="${C.carte}" stroke="${C.encre2}" stroke-width="2.5"/>`
      + tube("M830 222L892 230") + `<path class="cp-eau" d="M832 222L892 230"/>`
      + (dn ? tx(740, 248, `DN ≥ ${dn}`, "cp-c", "middle") : "")
      + tx(810, 282, "regard de", "cp-p", "middle") + tx(810, 298, "prélèvement", "cp-p", "middle")
      // ventilation
      + tube("M400 152V58") + tx(400, 50, "ventilation", "cp-p", "middle")
      // conduite d'aspiration fixe jusqu'au raccord, dans le mur
      + tube("M560 336V80H758")
      + `<rect x="758" y="66" width="14" height="28" rx="2" fill="${C.encre2}"/><rect x="776" y="34" width="12" height="112" fill="${C.paroi}" stroke="${C.gaineBord}"/>`
      + tx(660, 66, "raccord pour le camion", "cp-p", "middle") + tx(574, 124, "conduite d'aspiration", "cp-p")
      // légendes du bas
      + tx(405, 378, "débourbeur", "cp-b", "middle") + (ok ? tx(405, 398, `≥ ${nb(r.volumes.debourbeur_l, 0)} l`, "cp-c", "middle") : tx(405, 398, "les boues tombent", "cp-p", "middle"))
      + tx(557, 378, ok ? `séparateur TN ${nb(tn)}` : "séparateur", "cp-b", "middle") + tx(557, 398, "les graisses montent", "cp-p", "middle")
      + tx(678, 378, "cloison", "cp-b", "middle") + tx(678, 398, "l'eau passe dessous", "cp-p", "middle")
      + "</svg>";
  }

  racine.COUPE = { svg };
})(typeof window !== "undefined" ? window : this);
