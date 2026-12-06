import pytest
from app.main import app
from app.security import AuthenticatedUser, require_authenticated_user

@pytest.fixture(autouse=True)
def authenticated_api_requests():
    previous=app.dependency_overrides.copy()
    app.dependency_overrides[require_authenticated_user]=lambda:AuthenticatedUser(
        user_id="test-user",role="authenticated",claims={"sub":"test-user","role":"authenticated"},access_token="test-user-jwt"
    )
    yield
    app.dependency_overrides.clear()
    app.dependency_overrides.update(previous)
