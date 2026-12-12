"""Service-to-service authentication for the AI backend.

The Next.js BFF calls the AI service with a bearer token (AI_SERVICE_TOKEN).
Individual end-user context (userId/workspaceId) is forwarded as signed claims
so the AI service can enforce workspace isolation without re-implementing Auth.js.
"""


from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import settings

bearer_scheme = HTTPBearer(auto_error=False)


def sign_user_context(user_id: str, workspace_id: str) -> str:
    """Sign a short-lived context JWT used by the web BFF when proxying."""
    return jwt.encode(
        {"sub": user_id, "workspace_id": workspace_id, "iss": "traceforge-web"},
        settings.auth_secret,
        algorithm="HS256",
    )


def verify_service_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    """Authenticate the caller: either the shared service token or a user context JWT."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "missing_credentials", "message": "Authorization header required."},
        )
    token = credentials.credentials

    # 1) Shared service token (web BFF -> AI)
    if token == settings.ai_service_token:
        return {"actor": "service", "user_id": None, "workspace_id": None}

    # 2) Signed user context JWT (carries workspace isolation scope)
    try:
        claims = jwt.decode(token, settings.auth_secret, algorithms=["HS256"], issuer="traceforge-web")
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_token", "message": "Invalid credentials."},
        ) from exc

    user_id = claims.get("sub")
    workspace_id = claims.get("workspace_id")
    if not user_id or not workspace_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_claims", "message": "Token missing user/workspace scope."},
        )
    return {"actor": "user", "user_id": user_id, "workspace_id": workspace_id}


def require_workspace(scope: dict = Depends(verify_service_token)) -> str:
    """Return the workspace scope for this request (isolation boundary)."""
    workspace_id = scope.get("workspace_id")
    if not workspace_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "workspace_required",
                "message": "A workspace-scoped token is required for this operation.",
            },
        )
    return workspace_id
