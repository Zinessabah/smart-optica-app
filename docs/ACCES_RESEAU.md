# Accès réseau — Tailscale, pare-feu et appareils

Objectif : le serveur Smart Optica n'est joignable **que depuis le tailnet**, et
chaque appareil du tailnet n'atteint **que les ports dont il a besoin**.

Trois couches complémentaires :

| Couche | Rôle |
|---|---|
| **Identité Tailscale** | Quel appareil est autorisé (clé WireGuard, tag, approbation) |
| **ACL Tailscale** | Quels ports cet appareil peut atteindre |
| **Pare-feu du serveur** | Quelles interfaces réseau peuvent entrer (Tailscale uniquement) |
| **Authentification applicative** | Quel utilisateur, quel rôle, quelles données |

La MAC n'est **pas** utilisée : avec Tailscale, le serveur voit l'interface
virtuelle `tailscale0`, pas la MAC du MacBook, de l'iPad ou du téléphone. Les
MAC iOS/Android sont en plus randomisées et falsifiables.

---

## 1. Tagger les appareils dans Tailscale

Dans la console Tailscale → **Machines** → appareil → **Edit ACL tags** :

| Appareil | Tag |
|---|---|
| Serveur Smart Optica | `tag:smartoptica-server` |
| MacBook de Driss | `tag:driss-macbook` |
| iPad de Driss | `tag:driss-ipad` |
| Téléphone de Driss | `tag:driss-phone` |
| Appareil de l'opticien | `tag:opticien` |

Appliquer un tag peut demander une **ré-authentification** de l'appareil : à
faire avant la livraison, pas pendant une consultation.

Ensuite, appliquer `docs/TAILSCALE_ACL.hujson` dans **Access Controls**.

---

## 2. Appareils et clés

- [ ] **Approbation manuelle** : Settings → Device management → « Manually
      approve new devices ». Un nouvel appareil ne rejoint pas le tailnet sans
      validation.
- [ ] **2FA** sur le compte Tailscale administrateur.
- [ ] **Expiration des clés** :
  - appareils de Driss et de l'opticien : expiration activée, renouvellement
    planifié ;
  - serveur : expiration longue ou désactivée, sinon le tailnet perd le serveur.
- [ ] **Révoquer** immédiatement un appareil perdu ou remplacé.
- [ ] L'opticien n'est **pas** administrateur du tailnet.
- [ ] Les anciens appareils de test sont supprimés du tailnet.

---

## 3. Pare-feu du serveur — n'écouter que sur Tailscale

Exemple UFW. **À appliquer avec un accès console de secours** : une erreur peut
couper SSH et Tailscale.

```bash
# Vérifier le nom de l'interface Tailscale
ip link show | grep tailscale

sudo ufw default deny incoming
sudo ufw default allow outgoing

# Application (front)
sudo ufw allow in on tailscale0 to any port 5173 proto tcp
sudo ufw allow in on tailscale0 to any port 5177 proto tcp

# Admin et API : le port est ouvert sur l'interface Tailscale, mais les ACL
# n'y laissent accéder que les appareils de Driss.
sudo ufw allow in on tailscale0 to any port 5174 proto tcp
sudo ufw allow in on tailscale0 to any port 8000 proto tcp

# SSH : ouvert sur Tailscale, mais la règle SSH des ACL le réserve au MacBook
# SI Tailscale SSH est activé. Voir la note ci-dessous pour OpenSSH classique.
sudo ufw allow in on tailscale0 to any port 22 proto tcp

# Boucle locale : le proxy Vite joint l'API sur localhost:8000
sudo ufw allow in on lo

sudo ufw enable
sudo ufw status verbose
```

> ⚠️ **SSH — la règle ACL ne vaut que pour Tailscale SSH.** Avec OpenSSH
> classique, l'ACL Tailscale ne filtre pas le port 22 : tous les appareils du
> tailnet autorisés par UFW pourraient tenter une connexion. Dans ce cas :
> activer Tailscale SSH (recommandé), ou restreindre le port 22 à l'IP Tailscale
> du MacBook, ou ne pas ouvrir 22 sur `tailscale0` et passer par la console.

> ⚠️ Si Docker est installé, ses règles iptables peuvent contourner UFW.
> Vérifier `sudo iptables -L DOCKER-USER` ou désactiver l'exposition Docker.
> Ce projet tourne en systemd, pas en Docker : le cas ne devrait pas se poser.

> ⚠️ Ne pas ajouter de règle pour l'interface LAN (`eth0`, `wlan0`) si tu veux
> que **tout** passe par Tailscale. Si tu as besoin d'un accès local, utilise
> `https://localhost:5173` sur le serveur lui-même, ou le nom Tailscale.

Pour revenir en arrière depuis la console du serveur :

```bash
sudo ufw disable
```

---

## 4. Tests après application

### Depuis l'appareil de l'opticien

```bash
curl -kI "https://<SERVEUR>:5173"          # doit répondre
curl -kI "https://<SERVEUR>:5177"          # doit répondre
curl -kI "https://<SERVEUR>:5174"          # doit échouer
curl -kI "http://<SERVEUR>:8000/health"    # doit échouer
ssh <SERVEUR>                              # doit échouer
```

### Depuis le MacBook de Driss

```bash
curl -kI "https://<SERVEUR>:5174"          # doit répondre
curl -kI "http://<SERVEUR>:8000/health"    # doit répondre
ssh <SERVEUR>                              # doit répondre
```

### Depuis un appareil **hors Tailscale**, sur le même Wi-Fi

Toutes les tentatives doivent échouer : c'est le pare-feu qui bloque l'interface
LAN.

### Sur le serveur

```bash
sudo ufw status verbose
ss -ltnp | grep -E ':5173|:5174|:5177|:8000|:22'
```

Vérifier aussi l'URL et le certificat :

- l'adresse utilisée doit être couverte par le certificat mkcert (IP Tailscale
  ou nom MagicDNS ajouté au certificat) ;
- installer et approuver la CA mkcert sur l'iPad de l'opticien ;
- tester la caméra dans Safari (contexte HTTPS obligatoire).

---

## 5. Cycle de vie d'un appareil

| Événement | Action |
|---|---|
| Nouvel appareil de Driss | L'ajouter au tailnet, l'approuver, lui donner son tag |
| Nouvel appareil de l'opticien | L'ajouter, l'approuver, tag `tag:opticien` |
| Appareil perdu/volé | Révoquer dans Tailscale, retirer le tag, changer le mot de passe applicatif |
| Appareil remplacé | Révoquer l'ancien, taguer le nouveau |
| Départ de l'opticien | Révoquer son appareil, désactiver son compte applicatif, exporter ses données |

Revue trimestrielle : appareils, tags, clés, comptes applicatifs.

---

## 6. En cas de blocage

1. Accès console au serveur (clavier/écran ou IPMI).
2. `sudo ufw disable` pour rétablir l'accès.
3. Corriger l'ACL dans la console Tailscale, ou la règle UFW.
4. Réactiver et retester.

Garder une **procédure écrite** et un contact de secours. Ne jamais appliquer
une règle de pare-feu distante sans pouvoir revenir en arrière.
