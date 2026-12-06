import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app.main import app
from app.security import decode_supabase_access_token, require_authenticated_user

def test_protected_calculation_route_rejects_missing_bearer_token(monkeypatch):
    from app.security import require_authenticated_user
    previous=app.dependency_overrides.pop(require_authenticated_user,None)
    try:
        response=TestClient(app).post("/v1/finance/summary",json={"currency":"KES","entries":[]})
        assert response.status_code==401
    finally:
        if previous is not None:
            app.dependency_overrides[require_authenticated_user]=previous

def test_protected_route_fails_closed_when_supabase_url_is_missing(monkeypatch):
    from app.security import require_authenticated_user
    previous=app.dependency_overrides.pop(require_authenticated_user,None)
    monkeypatch.delenv("SUPABASE_URL",raising=False)
    try:
        response=TestClient(app).post("/v1/finance/summary",headers={"Authorization":"Bearer fake"},json={"currency":"KES","entries":[]})
        assert response.status_code==503
    finally:
        if previous is not None:
            app.dependency_overrides[require_authenticated_user]=previous

def test_token_decoder_rejects_non_authenticated_role(monkeypatch):
    import app.security as security
    class Key:
        key="test-public-key"
    class Client:
        def get_signing_key_from_jwt(self,token): return Key()
    monkeypatch.setattr(security,"_jwks_client",lambda url:Client())
    monkeypatch.setattr(security.jwt,"get_unverified_header",lambda token:{"alg":"ES256"})
    monkeypatch.setattr(security.jwt,"decode",lambda *args,**kwargs:{"sub":"u1","role":"service_role"})
    with pytest.raises(HTTPException) as error:
        decode_supabase_access_token("token","https://project.supabase.co")
    assert error.value.status_code==403

def test_token_decoder_checks_issuer_audience_and_algorithm(monkeypatch):
    import app.security as security
    captured={}
    class Key:
        key="public-key"
    class Client:
        def get_signing_key_from_jwt(self,token): return Key()
    def fake_decode(token,key,**kwargs):
        captured.update(kwargs)
        return {"sub":"u1","role":"authenticated"}
    monkeypatch.setattr(security,"_jwks_client",lambda url:Client())
    monkeypatch.setattr(security.jwt,"get_unverified_header",lambda token:{"alg":"ES256"})
    monkeypatch.setattr(security.jwt,"decode",fake_decode)
    claims=decode_supabase_access_token("token","https://project.supabase.co/")
    assert claims["sub"]=="u1"
    assert captured["issuer"]=="https://project.supabase.co/auth/v1"
    assert captured["audience"]=="authenticated"
    assert captured["algorithms"]==["ES256","RS256"]


def test_legacy_hs256_uses_only_backend_secret(monkeypatch):
    import app.security as security
    monkeypatch.setenv("SUPABASE_JWT_SECRET","server-only-test-secret")
    monkeypatch.setattr(security.jwt,"get_unverified_header",lambda token:{"alg":"HS256"})
    captured={}
    def fake_decode(token,key,**kwargs):
        captured["key"]=key
        captured.update(kwargs)
        return {"sub":"u1","role":"authenticated"}
    monkeypatch.setattr(security.jwt,"decode",fake_decode)
    claims=decode_supabase_access_token("token","https://project.supabase.co")
    assert claims["sub"]=="u1"
    assert captured["key"]=="server-only-test-secret"
    assert captured["algorithms"]==["HS256"]

def test_unsupported_signing_algorithm_is_rejected(monkeypatch):
    import app.security as security
    monkeypatch.setattr(security.jwt,"get_unverified_header",lambda token:{"alg":"none"})
    with pytest.raises(HTTPException) as error:
        decode_supabase_access_token("token","https://project.supabase.co")
    assert error.value.status_code==401
