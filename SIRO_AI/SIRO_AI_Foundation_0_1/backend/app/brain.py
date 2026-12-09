"""SIRO AI Brain: intent routing, memory-aware context, and task planning."""

from dataclasses import dataclass
from typing import Iterable

from .database import add_memory, search_memory
from .providers import ProviderError, generate_reply


@dataclass(frozen=True)
class BrainResult:
    intent: str
    task: dict
    reply: str
    provider: str
    memories_used: list[dict]

    def as_dict(self) -> dict:
        return {
            "intent": self.intent,
            "task": self.task,
            "reply": self.reply,
            "provider": self.provider,
            "memories_used": self.memories_used,
        }


def classify_intent(text: str) -> str:
    lowered = text.lower()
    code_terms = ("كود", "برمجة", "برنامج", "python", "javascript", "typescript", "bug", "خطأ برمجي")
    analysis_terms = ("حلل", "تحليل", "بيانات", "تقرير", "ملف", "مستند")
    improvement_terms = ("طوّر", "طور", "تحسين", "إصلاح", "مقترح", "اقترح", "اقتراح")
    system_terms = ("شغل", "افتح", "ملف", "مجلد", "كمبيوتر", "أمر")

    if any(term in lowered for term in improvement_terms):
        return "improvement"
    if any(term in lowered for term in code_terms):
        return "coding"
    if any(term in lowered for term in analysis_terms):
        return "analysis"
    if any(term in lowered for term in system_terms):
        return "system"
    return "chat"


def build_task(intent: str, text: str) -> dict:
    plans = {
        "chat": ["فهم الطلب", "توليد رد محادثة"],
        "coding": ["تحليل المتطلبات البرمجية", "اقتراح حل ومخطط تنفيذ", "تحديد الاختبارات المطلوبة"],
        "analysis": ["تحديد مصادر البيانات", "تلخيص النتائج", "إنتاج استنتاجات قابلة للتحقق"],
        "improvement": ["جمع التقييمات", "اقتراح تحسين", "طلب الموافقة قبل التنفيذ"],
        "system": ["تصنيف العملية المطلوبة", "طلب موافقة صريحة", "توثيق النتيجة في سجل التدقيق"],
    }
    return {
        "intent": intent,
        "requires_confirmation": intent in {"system", "coding", "improvement"},
        "steps": plans[intent],
        "status": "planned",
        "original_request": text,
    }


def maybe_save_explicit_memory(text: str) -> dict | None:
    markers = ("تذكر أن ", "تذكرني أن ", "احفظ أن ", "احفظ معلومة ")
    for marker in markers:
        if text.startswith(marker):
            content = text[len(marker):].strip()
            if content:
                memory_id = add_memory("fact", content, "chat")
                return {"id": memory_id, "type": "fact", "content": content}
    return None


async def process_request(
    text: str,
    history: Iterable[dict],
    provider_name: str,
) -> BrainResult:
    intent = classify_intent(text)
    task = build_task(intent, text)
    explicit_memory = maybe_save_explicit_memory(text)
    memories = search_memory(text, limit=5)
    if explicit_memory:
        memories.insert(0, explicit_memory)

    context = list(history)
    if memories:
        memory_text = "\n".join(
            f"- {item['content']}" for item in memories
        )
        context.append({
            "role": "system",
            "content": "ذكريات SIRO المسموح بإرجاعها:\n" + memory_text,
        })
    context.append({"role": "user", "content": text})

    try:
        reply = await generate_reply(context)
        used_provider = provider_name
    except ProviderError:
        if provider_name == "demo":
            raise
        used_provider = "demo"
        from .providers import generate_demo_reply
        reply = generate_demo_reply(context)

    return BrainResult(
        intent=intent,
        task=task,
        reply=reply,
        provider=used_provider,
        memories_used=memories,
    )
