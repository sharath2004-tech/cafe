import os

os.environ["CAFE_DATABASE_URL"] = "sqlite:///./test_auth.db"
if os.path.exists("test_auth.db"):
    os.remove("test_auth.db")

from fastapi.testclient import TestClient

from app.db import Base, engine
from app.main import app
from app.services import authkit

client = TestClient(app)
Base.metadata.create_all(engine)


def setup_function(_):
    authkit._hits.clear()


def test_register_verify_login_and_refresh_rotation():
    r = client.post("/auth/register", json={"name": "Asha Rao", "email": "Asha@Example.com", "password": "Passw0rd!", "cafe_name": "Chai Stop"})
    assert r.status_code == 200 and r.json()["status"] == "verification_sent"
    code = r.json()["dev_code"]

    # cannot log in before verifying the email
    bad = client.post("/auth/login-password", json={"email": "asha@example.com", "password": "Passw0rd!"})
    assert bad.status_code == 403 and bad.json()["detail"]["code"] == "email_unverified"

    assert client.post("/auth/verify-email", json={"email": "asha@example.com", "code": "000000"}).status_code == 400
    ok = client.post("/auth/verify-email", json={"email": "asha@example.com", "code": code})
    assert ok.status_code == 200 and ok.json()["outlet"]["name"] == "Chai Stop"

    lg = client.post("/auth/login-password", json={"email": "asha@example.com", "password": "Passw0rd!"})
    assert lg.status_code == 200
    h = {"Authorization": f"Bearer {lg.json()['token']}"}
    assert client.get("/auth/me", headers=h).json()["email"] == "asha@example.com"

    # refresh rotates: old token dies, new one works
    old = lg.json()["refresh_token"]
    rf = client.post("/auth/refresh", json={"refresh_token": old})
    assert rf.status_code == 200 and rf.json()["refresh_token"] != old
    assert client.post("/auth/refresh", json={"refresh_token": old}).status_code == 401
    assert client.post("/auth/logout", json={"refresh_token": rf.json()["refresh_token"]}).status_code == 200
    assert client.post("/auth/refresh", json={"refresh_token": rf.json()["refresh_token"]}).status_code == 401


def test_generic_errors_and_validation():
    wrong = client.post("/auth/login-password", json={"email": "asha@example.com", "password": "nope"})
    unknown = client.post("/auth/login-password", json={"email": "ghost@example.com", "password": "nope"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["detail"] == unknown.json()["detail"] == "Invalid email or password"
    weak = client.post("/auth/register", json={"name": "A B", "email": "x@y.com", "password": "short"})
    assert weak.status_code == 422


def test_password_reset_flow_and_no_enumeration():
    known = client.post("/auth/forgot", json={"email": "asha@example.com"})
    unknown = client.post("/auth/forgot", json={"email": "nobody@example.com"})
    assert known.status_code == unknown.status_code == 200 and known.json()["status"] == unknown.json()["status"]
    code = known.json()["dev_code"]
    assert client.post("/auth/reset", json={"email": "asha@example.com", "code": code, "new_password": "NewPass1!"}).status_code == 200
    assert client.post("/auth/login-password", json={"email": "asha@example.com", "password": "Passw0rd!"}).status_code == 401
    assert client.post("/auth/login-password", json={"email": "asha@example.com", "password": "NewPass1!"}).status_code == 200
    # code is single-use
    assert client.post("/auth/reset", json={"email": "asha@example.com", "code": code, "new_password": "Another1!"}).status_code == 400


def test_phone_otp_signup_then_login():
    r = client.post("/auth/otp/request", json={"phone": "+91 98765 00011"})
    assert r.status_code == 200
    code = r.json()["dev_code"]
    assert client.post("/auth/otp/verify", json={"phone": "+919876500011", "code": "111111" if code != "111111" else "222222"}).status_code == 400
    v = client.post("/auth/otp/verify", json={"phone": "+919876500011", "code": code})
    assert v.status_code == 200 and v.json()["needs_profile"] is True
    # signup token must not be usable as an API access token
    bad = client.get("/auth/me", headers={"Authorization": f"Bearer {v.json()['signup_token']}"})
    assert bad.status_code == 401
    p = client.post("/auth/profile-setup", json={"signup_token": v.json()["signup_token"], "name": "Ravi Kumar", "cafe_name": "Ravi Cafe"})
    assert p.status_code == 200 and p.json()["name"] == "Ravi Kumar"

    code2 = client.post("/auth/otp/request", json={"phone": "+919876500011"}).json()["dev_code"]
    again = client.post("/auth/otp/verify", json={"phone": "+919876500011", "code": code2})
    assert again.status_code == 200 and again.json()["token"]


def test_otp_lockout_after_too_many_attempts():
    code = client.post("/auth/otp/request", json={"phone": "+919800000001"}).json()["dev_code"]
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        client.post("/auth/otp/verify", json={"phone": "+919800000001", "code": wrong})
    assert client.post("/auth/otp/verify", json={"phone": "+919800000001", "code": code}).status_code == 400
