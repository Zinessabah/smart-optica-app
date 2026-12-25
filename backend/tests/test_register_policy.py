"""Politique d'inscription publique.

En production l'inscription libre est fermée par défaut (les comptes sont créés
par l'administrateur) ; ALLOW_PUBLIC_REGISTER=1 la réouvre explicitement.
En développement/test elle reste ouverte.
"""
import auth
from .conftest import register


def test_config_ouverte_en_test(client):
    r = client.get("/api/auth/config")
    assert r.status_code == 200
    assert r.json()["public_registration"] is True


def test_inscription_fermee_en_production(client, monkeypatch):
    monkeypatch.setattr(auth, "ENV", "production")
    monkeypatch.delenv("ALLOW_PUBLIC_REGISTER", raising=False)
    assert client.get("/api/auth/config").json()["public_registration"] is False
    r = register(client, "nouveau@test.ma", "Nouveau")
    assert r.status_code == 403, r.text
    assert "désactivée" in r.json()["detail"]


def test_override_explicite_reouvre_en_production(client, monkeypatch):
    monkeypatch.setattr(auth, "ENV", "production")
    monkeypatch.setenv("ALLOW_PUBLIC_REGISTER", "1")
    assert client.get("/api/auth/config").json()["public_registration"] is True
    r = register(client, "nouveau@test.ma", "Nouveau")
    assert r.status_code == 201, r.text
