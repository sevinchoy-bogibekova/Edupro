
 
"""
Gemini AI utility for EduPro LMS.
Generates lesson summaries and quizzes using Google Gemini API.
"""
import os
import json
import time
import urllib.request
import urllib.error
 
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
 
# Modulning "oxirgi xato" holati — chaqiruvchi (masalan generate_lesson_quiz)
# aniq nima uchun bo'sh natija qaytganini bilishi uchun.
LAST_ERROR = {"status": None, "message": None}
 
def _get_model_name() -> str:
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
    # Normalize: ensure it starts with "gemini-"
    if model and not model.startswith("gemini-"):
        model = f"gemini-{model}"
    return model
 
 
def call_gemini(
    prompt: str,
    max_tokens: int = 2048,
    json_mode: bool = False,
    response_schema: dict = None,
    max_retries: int = 3,
) -> str:
    """Call Gemini API and return the text response.
 
    If json_mode is True, ask Gemini to return strict, valid JSON directly.
    If response_schema is also given, Gemini is constrained to that exact
    structure (guarantees syntactically valid, on-shape JSON — not just a
    hope that free-form text happens to parse).
 
    Vaqtinchalik xatolarda (429 — juda ko'p so'rov / kvota, 500, 503 — server
    band) avtomatik ravishda kutib qayta urinadi (exponential backoff).
    Doimiy xatolarda (masalan 400 — noto'g'ri so'rov, 403 — kalit noto'g'ri)
    darhol to'xtaydi, chunki qayta urinish yordam bermaydi.
    """
    global LAST_ERROR
    LAST_ERROR = {"status": None, "message": None}
 
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key:
        LAST_ERROR = {"status": "no_key", "message": "GEMINI_API_KEY sozlanmagan"}
        return ""
 
    model = _get_model_name()
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={key}"
    )
    generation_config = {
        "temperature": 0.7,
        "maxOutputTokens": max_tokens,
    }
    if json_mode:
        generation_config["responseMimeType"] = "application/json"
    if response_schema:
        generation_config["responseSchema"] = response_schema
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": generation_config,
    }
    data = json.dumps(payload).encode("utf-8")
 
    RETRYABLE_CODES = {429, 500, 503}
    attempt = 0
    while True:
        attempt += 1
        req = urllib.request.Request(
            url, data=data, headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                candidates = result.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts:
                        return parts[0].get("text", "")
                # Model javob qaytardi, lekin bo'sh (masalan safety filter)
                finish_reason = (candidates[0].get("finishReason") if candidates else None)
                LAST_ERROR = {
                    "status": "empty_response",
                    "message": f"Gemini bo'sh javob qaytardi (finishReason={finish_reason})",
                }
                return ""
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            print(f"[AI] Gemini HTTP error {e.code} (urinish {attempt}/{max_retries}): {body[:500]}")
            LAST_ERROR = {"status": e.code, "message": body[:300]}
            if e.code in RETRYABLE_CODES and attempt < max_retries:
                time.sleep(2 ** attempt)  # 2s, 4s, 8s
                continue
            return ""
        except Exception as e:
            print(f"[AI] Gemini error (urinish {attempt}/{max_retries}): {e}")
            LAST_ERROR = {"status": "exception", "message": str(e)}
            if attempt < max_retries:
                time.sleep(2 ** attempt)
                continue
            return ""
 
 
def generate_lesson_summary(title: str, description: str, text_content: str) -> str:
    """Generate a concise Uzbek-language lesson summary/notes."""
    parts = []
    if title:
        parts.append(f"Dars nomi: {title}")
    if description:
        parts.append(f"Tavsif: {description}")
    if text_content:
        parts.append(f"Dars matni:\n{text_content[:3000]}")
 
    if not parts:
        return ""
 
    prompt = f"""Quyidagi dars haqida o'zbek tilida qisqa va tushunarli konspekt yozing.
Muhim tushunchalar va eslab qolish kerak bo'lgan narsalarni aniq yozing.
 
{chr(10).join(parts)}
 
Konspekt formati (emoji bilan):
📌 **Asosiy tushunchalar:**
• ...
 
🎯 **Muhim nuqtalar:**
• ...
 
💡 **Eslab qoling:**
• ...
 
Javobni faqat konspekt matni sifatida bering, boshqa izoh yozmang."""
 
    return call_gemini(prompt, max_tokens=1024)
 
 
QUIZ_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "question": {"type": "STRING"},
            "options": {
                "type": "ARRAY",
                "items": {"type": "STRING"},
            },
            "correctIndex": {"type": "INTEGER"},
            "explanation": {"type": "STRING"},
        },
        "required": ["question", "options", "correctIndex"],
    },
}
 
 
def generate_lesson_quiz(title: str, text_content: str, num_questions: int = 10, topics: str = "") -> list:
    """Generate multiple-choice quiz questions for a lesson. Returns list of question dicts.
 
    `topics` — foydalanuvchi kiritgan aniq mavzular/mavzu ro'yxati (ixtiyoriy).
    Kiritilgan bo'lsa, AI savollari shu mavzularga qat'iy mos bo'lishi kerak.
    """
    content_snippet = (text_content or title or "")[:2000]
    if not content_snippet and not (topics or "").strip():
        return []
 
    topics = (topics or "").strip()
    topics_block = (
        f"""
Quyidagi aniq mavzularni MAJBURIY qamrab oling — savollar faqat shu
mavzular doirasida bo'lishi kerak, boshqa mavzularga chetga chiqmang:
{topics}
"""
        if topics
        else ""
    )
 
    prompt = f"""Quyidagi dars mavzusi bo'yicha {num_questions} ta test savoli tuzib bering.
Har bir savolda 4 ta variant bo'lsin, faqat 1 tasi to'g'ri bo'lsin.
 
Dars: {title}
{f"Matn: {content_snippet}" if text_content else ""}
{topics_block}"""
 
    result = call_gemini(
        prompt,
        max_tokens=8000,
        json_mode=True,
        response_schema=QUIZ_SCHEMA,
    )
    if not result:
        return []
 
    # Extract JSON array from response
    try:
        start = result.find("[")
        end = result.rfind("]") + 1
        if start >= 0 and end > start:
            questions = json.loads(result[start:end])
            # Validate structure
            valid = []
            for q in questions:
                if (
                    isinstance(q, dict)
                    and q.get("question")
                    and isinstance(q.get("options"), list)
                    and len(q["options"]) >= 2
                    and isinstance(q.get("correctIndex"), int)
                ):
                    valid.append(q)
            return valid[:num_questions]
    except Exception as e:
        print(f"[AI] Quiz parse error: {e}")
    return []
 