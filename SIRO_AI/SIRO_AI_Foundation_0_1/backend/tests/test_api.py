from fastapi.testclient import TestClient
from app.main import app

def test_health():
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json()["status"] == "ok"

def test_chat_demo():
    with TestClient(app) as client:
        response = client.post("/v1/chat/completions", json={"message": "اختبار سيرو"})
        assert response.status_code == 200
        assert "reply" in response.json()


def test_brain_process():
    with TestClient(app) as client:
        response = client.post("/v1/brain/process", json={"message": "حلل أداء النظام واقترح تحسينات"})
        assert response.status_code == 200
        data = response.json()
        assert data["intent"] in {"analysis", "coding", "chat", "improvement", "system"}
        assert "reply" in data
        assert "task" in data


def test_explicit_memory_api():
    with TestClient(app) as client:
        created = client.post(
            "/v1/memory",
            json={"content": "المستخدم يفضل الإجابة بالعربية", "type": "preference"},
        )
        assert created.status_code == 200
        memory_id = created.json()["memory_id"]

        listed = client.get("/v1/memory")
        assert listed.status_code == 200
        assert any(item["id"] == memory_id for item in listed.json()["memories"])

        deleted = client.delete(f"/v1/memory/{memory_id}")
        assert deleted.status_code == 200
