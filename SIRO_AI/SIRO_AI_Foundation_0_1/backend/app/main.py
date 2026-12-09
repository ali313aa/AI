from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from .config import settings
from .database import (initialize, initialize_improvement_tables, save_message, recent_messages,
                       initialize_memory, add_memory, list_memories, delete_memory,
                       add_feedback, feedback_summary, list_proposals, set_proposal_status)
from .improvement import analyze_and_propose
from .providers import generate_reply, ProviderError
from .brain import classify_intent, build_task, process_request

@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize()
    initialize_memory()
    initialize_improvement_tables()
    yield

app = FastAPI(
    title="SIRO AI Core",
    version="0.1.0",
    description="Local-first foundation API for SIRO AI",
    lifespan=lifespan
)

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12000)

class FeedbackRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=3000)

class BrainRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12000)

class MemoryRequest(BaseModel):
    content: str = Field(min_length=1, max_length=3000)
    type: str = Field(default="fact", max_length=50)
    source: str = Field(default="api", max_length=100)

@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "siro-ai-core",
        "version": "0.1.0",
        "provider": settings.provider
    }

@app.get("/v1/conversations")
def conversations(limit: int = 30):
    limit = max(1, min(limit, 100))
    return {"messages": recent_messages(limit)}

@app.post("/v1/chat/completions")
async def chat(request: ChatRequest):
    user_text = request.message.strip()
    if not user_text:
        raise HTTPException(status_code=422, detail="Message cannot be blank.")

    history = recent_messages(20)
    context = [{"role": m["role"], "content": m["content"]} for m in history]
    context.append({"role": "user", "content": user_text})

    save_message("user", user_text)
    try:
        answer = await generate_reply(context)
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    save_message("assistant", answer)
    return {"reply": answer, "provider": settings.provider}


@app.get("/v1/brain/status")
def brain_status():
    return {
        "engine": "SIRO Brain",
        "version": "0.2.0",
        "intents": ["chat", "coding", "analysis", "improvement", "system"],
        "memory": "sqlite-approved",
        "automatic_system_actions": False,
        "automatic_source_editing": False,
    }


@app.post("/v1/brain/process")
async def brain_process(request: BrainRequest):
    user_text = request.message.strip()
    history = recent_messages(20)
    context = [{"role": m["role"], "content": m["content"]} for m in history]
    save_message("user", user_text)
    try:
        result = await process_request(user_text, context, settings.provider)
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    save_message("assistant", result.reply)
    return result.as_dict()


@app.post("/v1/memory")
def create_memory(request: MemoryRequest):
    memory_id = add_memory(request.type, request.content, request.source)
    return {"saved": True, "memory_id": memory_id}


@app.get("/v1/memory")
def get_memories(limit: int = 100):
    limit = max(1, min(limit, 500))
    return {"memories": list_memories(limit)}


@app.delete("/v1/memory/{memory_id}")
def remove_memory(memory_id: int):
    if not delete_memory(memory_id):
        raise HTTPException(status_code=404, detail="Memory not found.")
    return {"deleted": True, "memory_id": memory_id}


@app.get("/v1/improvement/status")
def improvement_status():
    summary = feedback_summary(100)
    proposals = list_proposals(50)
    return {
        "engine": "approval-gated-planner",
        "mode": "recommend_only",
        "automatic_source_editing": False,
        "automatic_deployment": False,
        "feedback_count": summary["count"],
        "average_rating": summary["average_rating"],
        "pending_proposals": sum(1 for p in proposals if p["status"] == "pending"),
    }

@app.post("/v1/improvement/feedback")
def improvement_feedback(request: FeedbackRequest):
    feedback_id = add_feedback(request.rating, request.comment.strip())
    return {"saved": True, "feedback_id": feedback_id}

@app.post("/v1/improvement/analyze")
def improvement_analyze():
    return analyze_and_propose()

@app.get("/v1/improvement/proposals")
def improvement_proposals():
    return {"proposals": list_proposals(50)}

@app.post("/v1/improvement/proposals/{proposal_id}/decision")
def improvement_decision(proposal_id: int, decision: str):
    if decision not in {"approved", "rejected"}:
        raise HTTPException(status_code=422, detail="Decision must be approved or rejected.")
    if not set_proposal_status(proposal_id, decision):
        raise HTTPException(status_code=404, detail="Proposal not found.")
    return {
        "proposal_id": proposal_id,
        "status": decision,
        "note": "الموافقة تسجل قرار المراجعة فقط؛ لا يتم تشغيل كود أو تعديل ملفات تلقائياً."
    }
