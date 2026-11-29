---
id: 2026-11-29-calculette-bac-a-graisse    # AAAA-MM-JJ-slug, écrit une fois, jamais modifié (même si le dossier bouge)
nom: Calculette Bac à graisse
type: application
statut: actif
pitch: Taille nominale d'un séparateur à graisses selon la NF EN 1825-2, volumes et raccordements, avec note de calcul B27.
cree: 2026-11-29
maj: 2026-11-29
tags: [plomberie, eaux-usees, separateur-graisses, calculette, en-1825]
stack: HTML + CSS + JS vanilla, une seule page, sans build (comme la Calculette Eau froide)
lancer: double-clic sur start.bat (serveur local, port 8781) ou ouvrir index.html ; pour le panneau navigateur, serveur local de .claude/launch.json
site: https://mamalric.github.io/calculette-bac-a-graisse/
depot: https://github.com/mamalric/calculette-bac-a-graisse
---

# Calculette Bac à graisse

## Objectif
Donner aux équipes de B27 une calculette web courte, publiée sur le Hub B27, pour choisir la taille nominale d'un séparateur à graisses (bac à graisse) d'une cuisine de restaurant, de restauration collective ou de métier de bouche, selon la NF EN 1825-2 (novembre 2002), § 6, et en tirer une note de calcul imprimable à la charte B27. Elle sert aussi au VISA : contrôler la taille proposée par l'entreprise ou imposée par la collectivité. Elle reprend de la Calculette Eau froide l'interface, la note et le pilotage par une IA, sans synoptique.

## État actuel
Carte validée le 2026-11-29 (version 1). Calculette codée et vérifiée dans le navigateur le 2026-11-29 : une page (`index.html`, `src/bac.js`, `src/bac.css`), moteur `src/en1825.js` (NF EN 1825-2 de novembre 2002, § 6 et annexe A ; NF EN 1825-1 de décembre 2004), coupe cotée `src/coupe.js` reprise de la Bible, note de calcul à la charte B27 (`src/note_b27.js` et `src/charte_b27.js` repris de l'Eau froide), synthèse, enregistrement, pilotage par une IA en `b27-outil 1` (`src/api_ia.js`, `src/mcp_serveur.js`, `llms.txt`, `b27-outil.json`). Débit par l'établissement (repas ou viande), par les équipements ou mesuré, le plus fort retenu ; taille calculée et taille retenue, en parallèle au-delà de TN 25 ; débourbeur, stockage des graisses, DN minimal ; installation ; contrôle d'une taille imposée ou proposée. Tests : `node tests/test_en1825.js` (17, dont les dix exemples de l'annexe C, recalculés : l'exemple 8 de la norme contient une erreur de calcul) et `node tests/test_ia.js` (9). Pas essayé : enregistrer puis rouvrir un fichier .json. En ligne depuis le 2026-11-29 : https://mamalric.github.io/calculette-bac-a-graisse/ (dépôt public `mamalric/calculette-bac-a-graisse`, branches `main` et `dev`, GitHub Pages depuis `main`), vérifiée en ligne. Carte du Hub passée en bêta avec l'adresse, commitée sur `dev` du Hub, pas encore poussée.

## Prochaine étape
Pousser le Hub (`dev` puis `main`) avec l'accord de Marius, pour que la carte bêta paraisse sur le portail. Essayer la calculette sur une vraie affaire, relire la note et essayer l'enregistrement en fichier puis sa réouverture.

## Utilisation
En local : double-clic sur `start.bat`, qui sert le dossier sur http://localhost:8781 et ouvre la calculette ; ou ouvrir `index.html` directement. Tests : `node tests/test_en1825.js` et `node tests/test_ia.js`.
