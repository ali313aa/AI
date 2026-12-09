import sqlite3
from pathlib import Path
from .config import settings

def connect():
    path = Path(settings.database_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn

def initialize():
    with connect() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS conversations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        conn.commit()

def save_message(role: str, content: str):
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO conversations(role, content) VALUES(?, ?)",
            (role, content)
        )
        conn.commit()
        return cur.lastrowid

def recent_messages(limit: int = 30):
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, role, content, created_at FROM conversations ORDER BY id DESC LIMIT ?",
            (limit,)
        ).fetchall()
    return [dict(row) for row in reversed(rows)]


def initialize_memory():
    with connect() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL,
                content TEXT NOT NULL,
                source TEXT NOT NULL,
                approved INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        conn.commit()


def add_memory(memory_type: str, content: str, source: str = "chat"):
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO memories(type, content, source) VALUES(?, ?, ?)",
            (memory_type, content.strip(), source)
        )
        conn.commit()
        return cur.lastrowid


def search_memory(query: str, limit: int = 5):
    terms = [term for term in query.lower().split() if len(term) >= 2]
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, type, content, source, created_at "
            "FROM memories WHERE approved=1 ORDER BY id DESC LIMIT 100"
        ).fetchall()
    memories = [dict(row) for row in rows]
    if not terms:
        return memories[:limit]
    scored = []
    for memory in memories:
        haystack = memory["content"].lower()
        score = sum(1 for term in terms if term in haystack)
        if score:
            scored.append((score, memory))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [memory for _, memory in scored[:limit]]


def list_memories(limit: int = 100):
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, type, content, source, approved, created_at "
            "FROM memories ORDER BY id DESC LIMIT ?",
            (limit,)
        ).fetchall()
    return [dict(row) for row in rows]


def delete_memory(memory_id: int):
    with connect() as conn:
        cur = conn.execute("DELETE FROM memories WHERE id=?", (memory_id,))
        conn.commit()
        return cur.rowcount == 1


def initialize_improvement_tables():
    with connect() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS improvement_feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
                comment TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        conn.execute('''
            CREATE TABLE IF NOT EXISTS improvement_proposals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                rationale TEXT NOT NULL,
                suggested_change TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending'
                    CHECK(status IN ('pending', 'approved', 'rejected', 'implemented')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        conn.commit()


def add_feedback(rating: int, comment: str = ''):
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO improvement_feedback(rating, comment) VALUES(?, ?)",
            (rating, comment)
        )
        conn.commit()
        return cur.lastrowid


def feedback_summary(limit: int = 100):
    with connect() as conn:
        rows = conn.execute(
            "SELECT rating, comment, created_at FROM improvement_feedback ORDER BY id DESC LIMIT ?",
            (limit,)
        ).fetchall()
    items = [dict(row) for row in rows]
    average = round(sum(x['rating'] for x in items) / len(items), 2) if items else None
    return {"count": len(items), "average_rating": average, "items": list(reversed(items))}


def add_proposal(title: str, rationale: str, suggested_change: str):
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO improvement_proposals(title, rationale, suggested_change) VALUES(?, ?, ?)",
            (title, rationale, suggested_change)
        )
        conn.commit()
        return cur.lastrowid


def list_proposals(limit: int = 50):
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, title, rationale, suggested_change, status, created_at "
            "FROM improvement_proposals ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(row) for row in rows]


def set_proposal_status(proposal_id: int, status: str):
    with connect() as conn:
        cur = conn.execute(
            "UPDATE improvement_proposals SET status=? WHERE id=?",
            (status, proposal_id)
        )
        conn.commit()
        return cur.rowcount == 1
