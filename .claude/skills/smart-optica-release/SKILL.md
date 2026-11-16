---
name: smart-optica-release
description: Use before declaring a Smart Optica change finished, committing, or deploying. Porte qualité du projet : lint, typecheck, tests unitaires, tests d'intégration, build, pytest backend, service systemd et conventions Git.
---

# Smart Optica — porte qualité et livraison

## Porte qualité (frontend)

Exécuter dans cet ordre, depuis la racine :

```bash
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run build
```

Ne pas annoncer « terminé » si l'une de ces commandes échoue. Les compteurs de
tests du README sont indicatifs et peuvent être obsolètes : citer la sortie
réelle de Vitest.

Points d'attention :
- `npm test` = logique pure (`src/core/**`), environnement node.
- `npm run test:integration` = `src/__tests__/**`, jsdom.
- Les avertissements « HTMLCanvasElement getContext() not implemented » sont
  normaux sous jsdom.
- Un build réussi n'excuse pas un test rouge, et inversement.

## Porte qualité (backend)

Si le backend est touché :

```bash
backend/venv/bin/python -I -m pytest backend/tests -q
```

La suite dure environ une minute. Ne pas la remplacer par un script de
diagnostic ponctuel.

## Checklist selon le type de changement

- **Géométrie / mesure** : test synthétique à projection connue + vérification
  des signes, de l'ordre des mires et du miroir ; rejouer une photo de référence
  si la pose change.
- **UI de mesure** : test d'intégration sur les libellés/OD-OG, la confiance et
  les valeurs affichées ; ne pas coder une précision en dur.
- **Backend** : test unitaire du module + contrat de réponse Pydantic ; vérifier
  que le champ calculé est bien déclaré dans le `response_model`.
- **Miroir** : cas asymétrique (pont décentré), image retournée et non retournée.
- **Confiance** : cas haute / moyenne / faible / non calibrée.

## Git

- Ne pas committer ni pousser sans demande explicite de l'utilisateur.
- Si on commite : brancher d'abord si on est sur la branche par défaut.
- Messages de commit en français, à l'impératif, cohérents avec l'historique
  du dépôt.
- Ne pas inclure dans le commit : secrets, `backend/.env`, uploads, certificats,
  modèles téléchargés, `node_modules`, `dist`, `scratch/`.
- Ne pas annuler des modifications non liées présentes dans le working tree.

## Déploiement

```bash
npm run build
systemctl --user restart smart-optica-frontend
systemctl --user restart smart-optica-backend
```

- Les services utilisateur sont `smart-optica-frontend`,
  `smart-optica-backend`, `smart-optica-admin`.
- Avant de lancer `npm run dev`, arrêter le service qui occupe le port.
- `./install.sh` est idempotent et ne réécrit pas les secrets existants ;
  `./uninstall.sh` conserve les données, `--purge` les supprime.

## Rapport final

Indiquer :
- ce qui a été modifié et pourquoi ;
- les commandes exécutées et leur résultat (tests, lint, build) ;
- les limites ou cas non couverts ;
- l'état Git (fichiers modifiés, non commités) si pertinent.

Ne pas prétendre qu'un test a passé sans l'avoir exécuté.
