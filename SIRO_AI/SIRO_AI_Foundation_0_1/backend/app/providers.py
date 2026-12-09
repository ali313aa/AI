import httpx
from .config import settings

class ProviderError(RuntimeError):
    pass


def generate_demo_reply(messages: list[dict]) -> str:
    latest = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    return (
        "مرحباً، أنا نواة SIRO AI التجريبية. تم استلام رسالتك وحفظها محلياً. "
        "اربط نموذج Ollama محلياً أو موصلاً سحابياً لتفعيل توليد الإجابات الحقيقي.\n\n"
        f"رسالتك: {latest}"
    )


async def generate_reply(messages: list[dict]) -> str:
    provider = settings.provider

    if provider == "demo":
        return generate_demo_reply(messages)

    if provider == "ollama":
        payload = {
            "model": settings.ollama_model,
            "messages": messages,
            "stream": False
        }
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                response = await client.post(f"{settings.ollama_url}/api/chat", json=payload)
                response.raise_for_status()
                data = response.json()
                return data["message"]["content"]
        except (httpx.HTTPError, KeyError, ValueError) as exc:
            raise ProviderError(f"Ollama provider failed: {exc}") from exc

    if provider == "openai_compatible":
        if not settings.api_key:
            raise ProviderError("SIRO_API_KEY is missing.")
        payload = {"model": settings.model, "messages": messages, "stream": False}
        headers = {"Authorization": f"Bearer {settings.api_key}"}
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                response = await client.post(
                    f"{settings.api_base_url}/chat/completions",
                    json=payload,
                    headers=headers
                )
                response.raise_for_status()
                return response.json()["choices"][0]["message"]["content"]
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            raise ProviderError(f"Cloud provider failed: {exc}") from exc

    raise ProviderError(f"Unsupported provider: {provider}")
