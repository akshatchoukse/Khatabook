from django.conf import settings


def test_register_creates_business_settings_and_templates(api, register, mongo_db):
    data = register(api, mobile="+91 98765 43210")
    assert data["business"]["name"] == "Sharma Kirana"
    user = mongo_db.users.find_one()
    assert user["mobile_number"] == "9876543210"
    assert "argon2" in user["password_hash"]
    assert mongo_db.business_settings.count_documents({"business_id": user["business_id"]}) == 1
    assert mongo_db.message_templates.count_documents({"business_id": user["business_id"]}) == 2


def test_duplicate_mobile_rejected(api, register):
    register(api)
    res = api.post("/api/v1/auth/register/", {"name": "X", "mobile_number": "09876543210",
                                              "password": "secret123", "business_name": "Y"}, format="json")
    assert res.status_code == 409


def test_login_with_mobile(api, register):
    register(api)
    ok_ = api.post("/api/v1/auth/login/", {"mobile_number": "+919876543210", "password": "secret123"}, format="json")
    assert ok_.status_code == 200 and ok_.json()["data"]["access_token"]
    bad = api.post("/api/v1/auth/login/", {"mobile_number": "9876543210", "password": "wrong1234"}, format="json")
    assert bad.status_code == 401
    unknown = api.post("/api/v1/auth/login/", {"mobile_number": "9123456789", "password": "secret123"}, format="json")
    assert unknown.status_code == 401


def test_protected_route_requires_token(api):
    assert api.get("/api/v1/auth/me/").status_code == 401
    assert api.get("/api/v1/customers/").status_code == 401


def test_tampered_token_rejected(api, owner):
    api.credentials(HTTP_AUTHORIZATION="Bearer " + owner["access_token"][:-3] + "abc")
    assert api.get("/api/v1/auth/me/").status_code == 401


def test_refresh_rotation_and_reuse_detection(api, register):
    register(api)
    old = api.cookies[settings.REFRESH_COOKIE_NAME].value
    assert api.post("/api/v1/auth/refresh/").status_code == 200
    new = api.cookies[settings.REFRESH_COOKIE_NAME].value
    assert new != old
    api.cookies[settings.REFRESH_COOKIE_NAME] = old
    assert api.post("/api/v1/auth/refresh/").status_code == 401
    api.cookies[settings.REFRESH_COOKIE_NAME] = new
    assert api.post("/api/v1/auth/refresh/").status_code == 401  # whole family revoked


def test_refresh_requires_csrf_header(register):
    from rest_framework.test import APIClient
    c = APIClient()
    register(c)
    assert c.post("/api/v1/auth/refresh/").status_code == 403


def test_change_password_invalidates_old_tokens(api, owner):
    old_access = owner["access_token"]
    res = api.post("/api/v1/auth/change-password/", {"current_password": "secret123", "new_password": "newpass99"},
                   format="json")
    assert res.status_code == 200
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {old_access}")
    assert api.get("/api/v1/auth/me/").status_code == 401
    assert api.post("/api/v1/auth/login/", {"mobile_number": "9876543210", "password": "newpass99"},
                    format="json").status_code == 200
