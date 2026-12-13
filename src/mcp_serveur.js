#!/usr/bin/env node
/* Calculette Bac à graisse : serveur MCP local (transport stdio), sans dépendance. Il expose les
   outils de src/api_ia.js qui tournent partout (catalogue, exemple, calcul) ; la note de calcul,
   elle, se produit dans la page (outil bac_graisse_note en WebMCP ou window.B27.note()).
   La boucle du serveur (MCP 2026-07-28 et 2025-11-25) est la partie commune des outils B27
   (src/pilotage_ia.js).
   Usage :
     node src/mcp_serveur.js                 serveur MCP
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
require("./pilotage_ia.js").serveurMCP({
  outil: IA.OUTIL,
  outils: IA.outils(),
  description: IA.description,
  etiquette: "bac-a-graisse",
  instructions: `${IA.OUTIL.description} Commencer par bac_graisse_catalogue et bac_graisse_exemple pour le format, puis bac_graisse_calculer. Chaque résumé dit s'il est conforme, cite le paragraphe du texte dans ses alertes et liste les valeurs prises par défaut (completions) : les rapporter à l'utilisateur, en particulier la température (ft), les détergents (fr) et le type d'établissement, qui sont des choix de l'ingénieur. La note de calcul se produit dans la page ${IA.OUTIL.url} (outils WebMCP ou window.B27.note()). ${IA.OUTIL.avertissement}`
});
