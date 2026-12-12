"""Service token / user-context JWT authentication tests."""

import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.core.security import require_workspace, sign_user_context, verify_service_token


class _Creds:
    def __init__(self, token: str):
        self.credentials = token


def test_service_token_accepted():
    scope = verify_service_token(_Creds(settings.ai_service_token))
    assert scope["actor"] == "service"
    assert scope["workspace_id"] is None


def test_user_context_jwt_accepted_and_scoped():
    token = sign_user_context(user_id="user-1", workspace_id="ws-1")
    scope = verify_service_token(_Creds(token))
    assert scope["actor"] == "user"
    assert scope["user_id"] == "user-1"
    assert scope["workspace_id"] == "ws-1"
    assert require_workspace(scope) == "ws-1"


def test_missing_credentials_rejected():
    with pytest.raises(HTTPException) as exc:
        verify_service_token(None)
    assert exc.value.status_code == 401


def test_garbage_token_rejected():
    with pytest.raises(HTTPException) as exc:
        verify_service_token(_Creds("not-a-jwt"))
    assert exc.value.status_code == 401


def test_service_token_cannot_access_workspace_scoped_routes():
    scope = verify_service_token(_Creds(settings.ai_service_token))
    with pytest.raises(HTTPException) as exc:
        require_workspace(scope)
    assert exc.value.status_code == 400
    assert exc.value.detail["code"] == "workspace_required"


def test_token_from_other_issuer_rejected():
    import time

    from jose import jwt

    forged = jwt.encode(
        {"sub": "u", "workspace_id": "w", "iss": "someone-else", "iat": 0, "exp": int(time.time()) + 60},
        "wrong-secret",
        algorithm="HS256",
    )
    with pytest.raises(HTTPException):
        verify_service_token(_Creds(forged))
