import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models import User
from app.core.auth import make_password_hash, create_session

SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def override_get_db():
    try:
        db = TestingSessionLocal()
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db

@pytest.fixture(scope="function")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)

@pytest.fixture(scope="function")
def client(db_session):
    with TestClient(app, base_url="http://127.0.0.1") as c:
        yield c

@pytest.fixture(scope="function")
def test_user(db_session):
    user = User(username="testuser", password_hash=make_password_hash("password123"))
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user

@pytest.fixture(scope="function")
def auth_client(client, db_session, test_user):
    # Buat request semu untuk create_session (membutuhkan objek request dengan client.host)
    class FakeRequest:
        class FakeClient:
            host = "127.0.0.1"
        client = FakeClient()
        headers = {"user-agent": "test-agent"}
        
    token, auth_session = create_session(db_session, test_user, FakeRequest())
    client.cookies.set("paralife_ai_session", token)
    return client, auth_session.csrf_token
