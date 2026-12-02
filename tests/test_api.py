from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_does_not_expose_secrets():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "ai_configured" in body
    assert "api_key" not in body


def test_homepage_is_served():
    response = client.get("/")
    assert response.status_code == 200
    assert "Nexora AI Chat" in response.text


def test_chat_rejects_blank_message():
    response = client.post("/api/chat", json={"messages": [{"role": "user", "content": "   "}]})
    assert response.status_code == 422


def test_chat_requires_latest_message_to_be_user():
    response = client.post("/api/chat", json={"messages": [{"role": "assistant", "content": "Hello"}]})
    assert response.status_code == 422
