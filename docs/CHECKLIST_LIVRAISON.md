# Checklist de livraison — Smart Optica

Livraison à un opticien, application hébergée sur le serveur local de Driss,
accès par **Tailscale** uniquement.

> Cette checklist est un document de travail. Les points légaux (consentement,
> accord de sous-traitance, loi 09-08 / RGPD) doivent être validés par un
> juriste. Les commandes de sauvegarde sont des exemples : adapter les chemins
> et ne jamais afficher les secrets dans un terminal partagé.

---

## 0. Décisions à prendre avant de toucher au serveur

- [ ] **Instance dédiée** ou instance partagée ? Recommandé : instance dédiée
      (`./install.sh --instance opticien`) pour séparer bases, photos et
      sauvegardes.
- [ ] **Qui est responsable du traitement ?** L'opticien (ses patients).
      Driss héberge : accord écrit de sous-traitance / hébergement.
- [ ] **Qui administre le serveur ?** Driss. L'opticien n'a ni SSH, ni admin,
      ni accès Tailscale admin.
- [ ] **Durée de conservation** des photos et mesures, et procédure de purge.
- [ ] **Qui utilise la base enrichie pour la calibration morphologie ?**
      Si Driss utilise les ratios/labels des patients de l'opticien, c'est un
      usage secondaire : consentement et accord écrit nécessaires.

---

## 1. Données et base

- [ ] Base **propre** : aucune mesure de test, aucun patient de démonstration.
- [ ] Vérifier que **chaque mesure a sa photo** sur disque. Incident constaté :
      56 mesures, 13 photos présentes, 43 manquantes.
- [ ] Restaurer les photos récupérables depuis l'ancienne installation ou
      supprimer les mesures orphelines.
- [ ] Compte **administrateur** de Driss créé.
- [ ] Compte **opticien** créé, rôle non-admin.
- [ ] Vérifier qu'un compte non-admin ne voit que ses propres mesures.
- [ ] **Export complet** testé : dump PostgreSQL + archive `backend/uploads`.
- [ ] **Suppression** d'un patient testée : enregistrement DB **et** photos.
- [ ] Notice d'information patient + recueil de consentement.
- [ ] Accord écrit d'hébergement / sous-traitance.

---

## 2. Réseau et sécurité

- [ ] Appliquer les ACL Tailscale : voir `docs/TAILSCALE_ACL.hujson`.
- [ ] Appareil de l'opticien **taggé** `tag:smartoptica-opticien`.
- [ ] L'opticien n'est **pas** administrateur du tailnet.
- [ ] Depuis l'appareil de l'opticien :
  - [ ] `https://<SERVEUR>:5173` → application accessible ;
  - [ ] `https://<SERVEUR>:5174` → **refusé** (admin) ;
  - [ ] `http://<SERVEUR>:8000/health` → **refusé** (API directe) ;
  - [ ] `ssh <SERVEUR>` → **refusé**.

```bash
# Depuis l'appareil de l'opticien (remplacer <SERVEUR>)
curl -kI "https://<SERVEUR>:5173"          # doit répondre
curl -kI "https://<SERVEUR>:5174"          # doit échouer
curl -kI "http://<SERVEUR>:8000/health"    # doit échouer
ssh <SERVEUR>                              # doit échouer
```
- [ ] Si l'opticien est sur le **même réseau physique**, vérifier que le LAN
      direct est bloqué (pare-feu) ou que les services n'écoutent pas sur le
      LAN.
- [ ] Certificat **mkcert** installé et approuvé sur l'iPad de l'opticien.
- [ ] URL de livraison stable : IP Tailscale ou MagicDNS, couverte par le
      certificat.
- [ ] Expiration des clés Tailscale : appareil serveur sans expiration courte,
      appareil opticien avec renouvellement planifié.
- [ ] Tailscale SSH désactivé pour l'opticien (ou ACL sans règle SSH).
- [ ] Mots de passe uniques, pas de compte partagé.
- [ ] Vérifier que `backend/.env` n'est pas accessible depuis l'application.

---

## 3. Sauvegardes et restauration

- [ ] Sauvegarde **quotidienne** de PostgreSQL **et** de `backend/uploads`,
      ensemble, dans la même archive logique.
- [ ] Inclure `backend/data/morphology_feedback.jsonl` : labels de
      morphologie (ratios, pose, forme détectée/corrigée), **sans photo ni
      identité patient**. Si ces labels servent à améliorer le modèle, le
      consentement et l'accord de l'opticien sont nécessaires.
- [ ] Chiffrement de la sauvegarde.
- [ ] Support distinct du serveur (disque externe, autre machine, stockage
      chiffré).
- [ ] Rotation : combien de jours/semaines/mois conserver.
- [ ] **Test de restauration** sur une instance de test :
  - [ ] restaurer la base ;
  - [ ] restaurer les photos ;
  - [ ] ouvrir une mesure et vérifier que la photo s'affiche ;
  - [ ] générer un PDF.
- [ ] Procédure écrite de restauration, accessible hors du serveur.
- [ ] Monitoring de l'espace disque et alerte.

Exemple de sauvegarde (à adapter, sans afficher les secrets) :

```bash
# Depuis la racine du projet
source backend/.env          # contient DATABASE_URL (ne pas l'afficher)
pg_dump "$DATABASE_URL" | gzip > "/sauvegardes/db-$(date +%F).sql.gz"
tar -czf "/sauvegardes/uploads-$(date +%F).tgz" backend/uploads
```

> Le test de restauration est plus important que la sauvegarde elle-même.
> Une sauvegarde jamais restaurée n'est pas une sauvegarde.

---

## 4. Exploitation

- [ ] Services `systemd --user` actifs et activés au démarrage.
- [ ] `linger` activé pour que les services tournent sans session ouverte.
- [ ] Monitoring `/health` avec alerte (mail, Telegram, autre).
- [ ] Procédure de redémarrage :
      `systemctl --user restart smart-optica-backend smart-optica-frontend`.
- [ ] Procédure de mise à jour :
  - [ ] sauvegarde ;
  - [ ] `git pull` / nouveau build ;
  - [ ] `npm run build` ;
  - [ ] redémarrage ;
  - [ ] test `/health` + une mesure de bout en bout ;
  - [ ] rollback prévu (commit précédent + restauration).
- [ ] Logs accessibles et rotation :
      `journalctl --user -u smart-optica-backend`.
- [ ] Modèle MediaPipe présent localement (pas de téléchargement au premier
      démarrage en cas de coupure Internet).
- [ ] Limite de taille d'upload et validation des images vérifiées.
- [ ] Licences et attributions des composants (MediaPipe, OpenCV, etc.).

---

## 5. Formation de l'opticien

- [ ] Protocole photo :
  - [ ] version du clip ;
  - [ ] distance et cadrage ;
  - [ ] lumière, reflets, lunettes ;
  - [ ] photo de face puis profil droit ;
  - [ ] résolution minimale.
- [ ] Calibration : 5 mires faciales (clip v23.5), contrôle, verrouillage.
- [ ] Pupilles : loupe, contraste cornée, pointage manuel.
- [ ] Lecture du niveau de confiance et des contrôles objectifs.
- [ ] PDF, historique, suppression d'une mesure.
- [ ] Réalité augmentée : **indicative**, ne remplace pas l'essayage et
      n'intervient pas dans les mesures cliniques.
- [ ] Que faire en cas de panne : qui contacter, quel délai, comment continuer.
- [ ] Remise d'une fiche d'une page.

---

## 6. Validation métrologique

- [ ] 20–30 patients.
- [ ] Comparer DP, pont et boxing à une référence (frontofocomètre, centrage
      existant).
- [ ] Mesurer le **biais moyen** et la **répétabilité**, pas seulement un cas
      favorable.
- [ ] Documenter les écarts et les cas difficiles (peau sombre, reflets,
      asymétrie, lunettes, clip mal placé).
- [ ] Noter la version du logiciel et du clip utilisée.
- [ ] Conserver le rapport de validation avec la livraison.

---

## 7. Jour de livraison

- [ ] Installation neuve ou instance dédiée.
- [ ] Secrets neufs : `JWT_SECRET`, mot de passe PostgreSQL, compte admin.
- [ ] Aucun `.env` de développement réutilisé.
- [ ] Test depuis l'appareil de l'opticien, via Tailscale.
- [ ] Test complet : photo face → profil → calibration → pupilles → PDF.
- [ ] Test historique + suppression.
- [ ] Test sauvegarde + restauration.
- [ ] Remise des accès, de la fiche protocole et du contact support.
- [ ] Sign-off écrit (qui a testé, quoi, quand).

---

## 8. Après livraison

- [ ] Vérifier la première sauvegarde automatique.
- [ ] Vérifier les logs et le monitoring.
- [ ] Recueillir les premiers retours.
- [ ] Planifier la calibration morphologie après **20–30 labels** corrigés.
- [ ] Ne pas modifier les seuils de morphologie sans labels : plus de photos
      ne suffit pas.
