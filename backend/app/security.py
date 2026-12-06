"""Request-scoped Supabase access-token verification.

Asymmetric Supabase signing keys are preferred; legacy HS256 is accepted only with a server-side secret. The API never trusts a
business_id supplied by the caller and does not use a service-role key.
"""
from dataclasses import dataclass
from functools import lru_cache
import os

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient, PyJWTError

bearer_scheme = HTTPBearer(auto_error=False)

@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    user_id: str
    role: str
    claims: dict
    access_token: str

@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, timeout=5)

def decode_supabase_access_token(token: str, supabase_url: str) -> dict:
    base=supabase_url.rstrip("/")
    issuer=f"{base}/auth/v1"
    try:
        header=jwt.get_unverified_header(token)
        algorithm=header.get("alg")
        common={
            "audience":"authenticated",
            "issuer":issuer,
            "options":{"require":["exp","iat","sub","iss","aud"]},
        }
        if algorithm=="HS256":
            # Legacy Supabase projects may still use the legacy JWT secret.
            # This secret belongs only in the backend environment, never the browser.
            secret=os.getenv("SUPABASE_JWT_SECRET","")
            if not secret:
                raise jwt.InvalidTokenError("Legacy JWT secret is not configured")
            claims=jwt.decode(token,secret,algorithms=["HS256"],**common)
        elif algorithm in {"ES256","RS256"}:
            jwks_url=f"{issuer}/.well-known/jwks.json"
            signing_key=_jwks_client(jwks_url).get_signing_key_from_jwt(token)
            claims=jwt.decode(token,signing_key.key,algorithms=["ES256","RS256"],**common)
        else:
            raise jwt.InvalidAlgorithmError("Unsupported JWT signing algorithm")
    except Exception as exc:
        # Do not expose token, key, or verifier internals to API callers.
        raise HTTPException(status_code=401,detail="Invalid or expired access token") from exc
    user_id=claims.get("sub")
    if not isinstance(user_id,str) or not user_id:
        raise HTTPException(status_code=401,detail="Access token has no user identity")
    if claims.get("role")!="authenticated":
        raise HTTPException(status_code=403,detail="Access token role is not permitted")
    return claims

def require_authenticated_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower()!="bearer":
        raise HTTPException(status_code=401,detail="Bearer access token required",headers={"WWW-Authenticate":"Bearer"})
    supabase_url=os.getenv("SUPABASE_URL","").strip()
    if not supabase_url:
        raise HTTPException(status_code=503,detail="API authentication is not configured")
    claims=decode_supabase_access_token(credentials.credentials,supabase_url)
    return AuthenticatedUser(user_id=claims["sub"],role=claims["role"],claims=claims,access_token=credentials.credentials)
