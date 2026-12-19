
 
"""
Gemini AI utility for EduPro LMS.
Generates lesson summaries and quizzes using Google Gemini API.
"""
import os
import json
import random
import re
import time
import urllib.request
import urllib.error
 
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
# Gemini kaliti 401/403 qaytarsa, qayta urinib vaqt yo'qotmaslik uchun
# shu jarayon davomida o'chirib qo'yamiz va zaxira AI xizmatiga o'tamiz.
_GEMINI_KEY_INVALID = False

# Zaxira AI xizmati (kalit talab qilmaydi). Gemini ishlamasa avtomatik
# shu xizmatdan foydalanamiz — "AI bilan test yaratish" doim ishlashi uchun.
POLLINATIONS_URL = os.environ.get("POLLINATIONS_URL", "https://text.pollinations.ai/openai")
POLLINATIONS_MODEL = os.environ.get("POLLINATIONS_MODEL", "openai")
 
# Modulning "oxirgi xato" holati — chaqiruvchi (masalan generate_lesson_quiz)
# aniq nima uchun bo'sh natija qaytganini bilishi uchun.
LAST_ERROR = {"status": None, "message": None}
# Oxirgi savollar qayerdan olinganini bildiradi: "gemini", "pollinations"
# yoki "local" (kalitsiz zaxira generator).
LAST_SOURCE = None
 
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
    global LAST_ERROR, _GEMINI_KEY_INVALID
    LAST_ERROR = {"status": None, "message": None}
 
    key = os.environ.get("GEMINI_API_KEY", "")
    if _GEMINI_KEY_INVALID:
        LAST_ERROR = {"status": "invalid_key", "message": "Gemini kaliti oldin rad etilgan"}
        return ""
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
            if e.code in (401, 403):
                _GEMINI_KEY_INVALID = True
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


def call_pollinations(
    prompt: str,
    max_tokens: int = 4096,
    json_mode: bool = False,
) -> str:
    """Zaxira AI xizmati (kalit talab qilmaydi, OpenAI-mos API)."""
    global LAST_ERROR
    system = (
        "Sen o'quv markazlari uchun test tuzuvchi yordamchisan. "
        "Javobni faqat o'zbek tilida ber."
    )
    if json_mode:
        system += (
            " Faqat to'g'ri JSON qaytar, boshqa matn, izoh yoki ``` belgilarini yozma."
        )
    payload = {
        "model": POLLINATIONS_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.7,
        "max_tokens": min(int(max_tokens or 2048), 4096),
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        POLLINATIONS_URL, data=data, headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            result = json.loads(resp.read().decode("utf-8"))
        choices = result.get("choices") or []
        if choices:
            content = (choices[0].get("message") or {}).get("content") or ""
            if content.strip():
                return content
        LAST_ERROR = {"status": "empty_response", "message": "Zaxira AI bo'sh javob qaytardi"}
        return ""
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        print(f"[AI] Fallback HTTP error {e.code}: {body[:300]}")
        status = e.code
        if e.code == 402:
            status = 429  # kunlik/daqiqali limit — 429 kabi ko'rsatamiz
        LAST_ERROR = {"status": status, "message": body[:300]}
        return ""
    except Exception as e:
        print(f"[AI] Fallback error: {e}")
        LAST_ERROR = {"status": "exception", "message": str(e)}
        return ""


def call_ai(
    prompt: str,
    max_tokens: int = 2048,
    json_mode: bool = False,
    response_schema: dict = None,
) -> str:
    """Avval Gemini (kalit bo'lsa), ishlamasa zaxira AI xizmatini sinaydi."""
    global LAST_ERROR, LAST_SOURCE
    LAST_SOURCE = None
    gemini_err = None
    if os.environ.get("GEMINI_API_KEY") and not _GEMINI_KEY_INVALID:
        text = call_gemini(
            prompt,
            max_tokens=max_tokens,
            json_mode=json_mode,
            response_schema=response_schema,
        )
        if text:
            LAST_SOURCE = "gemini"
            return text
        gemini_err = dict(LAST_ERROR)

    # Zaxira provayder ixtiyoriy (maxfiylik uchun standart holatda o'chiq).
    # Yoqish uchun .env ga AI_FALLBACK_PROVIDER=pollinations yoziladi.
    fallback = os.environ.get("AI_FALLBACK_PROVIDER", "none").strip().lower()
    if fallback in ("none", "off", "0", "false", "no", ""):
        if gemini_err:
            LAST_ERROR = gemini_err
        return ""

    text = call_pollinations(prompt, max_tokens=max_tokens, json_mode=json_mode)
    if text:
        LAST_ERROR = {"status": None, "message": None}
        LAST_SOURCE = "pollinations"
        return text
    fallback_err = dict(LAST_ERROR or {})
    # Gemini kaliti noto'g'ri bo'lsa, aynan shu sababni ko'rsatamiz —
    # foydalanuvchi kalitni yangilashi kerakligini tushunsin.
    if gemini_err and gemini_err.get("status") in (400, 401, 403, 404, "invalid_key"):
        LAST_ERROR = gemini_err
    else:
        LAST_ERROR = fallback_err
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
 
    return call_ai(prompt, max_tokens=1024)
 
 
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
 
 
# ── Kalitsiz zaxira generator ────────────────────────────────────────
# Gemini ishlamasa (kalit yo'q yoki noto'g'ri), bo'lim butunlay bo'sh
# qolmasligi uchun mavzular matnidan oddiy test savollari tuzamiz.
# Bu savollar sun'iy intellekt darajasida emas, lekin o'qituvchi ularni
# ko'rib chiqib tahrirlashi mumkin.

_STOPWORDS = {
    "va", "bilan", "uchun", "ham", "bu", "shu", "qaysi", "mavzu", "mavzusi",
    "mavzular", "test", "testi", "savol", "savollar", "bo'yicha", "haqida",
    "nima", "qanday", "asosiy", "uning", "ular", "biz", "siz", "men", "sen",
    "lar", "dan", "ga", "da", "ni", "ning", "ki", "esa", "yoki", "lekin",
    "ammo", "chunki", "shuningdek", "jumladan", "qo'llanilishi",
    "qo'llaniladi", "ishlatiladi", "tushuncha", "tushunchalar", "bo'ladi",
}

_WORD_RE = re.compile(r"[0-9A-Za-zÀ-ÖØ-öø-ÿĀ-žА-Яа-яЁёʻʼ'’\-]+", re.UNICODE)

_GENERIC_WORDS = [
    "ma'lumot", "tushuncha", "jarayon", "natija", "usul", "vosita",
    "qoida", "misol", "xususiyat", "hodisa",
]

_GENERIC_PHRASES = [
    "Boshqa fan bo'limi", "Umumiy tushuncha",
    "Mavzuga aloqasi yo'q", "Qo'shimcha ma'lumot",
]


def _significant_words(text: str) -> list:
    words = []
    for match in _WORD_RE.finditer(text or ""):
        word = match.group(0).strip("-'’ʻ")
        if len(word) < 4 or word.isdigit():
            continue
        if word.lower() in _STOPWORDS:
            continue
        if word.lower() not in {w.lower() for w in words}:
            words.append(word)
    return words


def _split_phrases(title: str, content: str, topics: str) -> list:
    raw = []
    if topics:
        raw.extend(re.split(r"[,;\n•]+", topics))
    if content:
        raw.extend(re.split(r"[.!?\n]+", content))
    if title:
        raw.append(title)
    phrases = []
    seen = set()
    for phrase in raw:
        phrase = re.sub(r"\s+", " ", phrase or "").strip(" .:-–—")
        if len(phrase) < 4 or len(phrase) > 180:
            continue
        key = phrase.lower()
        if key in seen:
            continue
        seen.add(key)
        phrases.append(phrase)
    return phrases[:24]


def _pick_distractors(correct: str, pool: list, count: int = 3) -> list:
    picked = []
    seen = {correct.lower()}
    for word in list(pool) + _GENERIC_WORDS:
        key = str(word).strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        picked.append(str(word).strip())
        if len(picked) >= count:
            break
    while len(picked) < count:
        picked.append(f"Variant {len(picked) + 2}")
    return picked[:count]


def _build_question(question: str, correct: str, distractors: list, explanation: str, rng) -> dict:
    options = [correct] + [d for d in distractors if d.lower() != correct.lower()][:3]
    while len(options) < 4:
        options.append(f"Variant {len(options) + 1}")
    rng.shuffle(options)
    return {
        "question": question,
        "options": options,
        "correctIndex": options.index(correct),
        "explanation": explanation,
    }


def generate_local_quiz(title: str, text_content: str = "", num_questions: int = 10, topics: str = "") -> list:
    """Kalitsiz zaxira generator: mavzu matnidan oddiy test savollari tuzadi."""
    title = (title or "").strip()
    phrases = _split_phrases(title, text_content or "", topics or "")
    if not phrases:
        return []

    pool = []
    for phrase in phrases:
        for word in _significant_words(phrase):
            if word.lower() not in {w.lower() for w in pool}:
                pool.append(word)

    rng = random.Random(20261219 + max(1, min(int(num_questions or 10), 20)))
    questions = []
    seen = set()

    def add(q):
        key = q["question"].strip().lower()
        if not key or key in seen:
            return False
        seen.add(key)
        questions.append(q)
        return True

    # 1) Matndan bo'sh joy (cloze) savollari — eng foydali qism.
    cloze = []
    for phrase in phrases:
        words = _significant_words(phrase)
        ordered = sorted(words, key=len, reverse=True)[:8]
        for word in ordered:
            pattern = re.compile(
                r"(?<![\w])" + re.escape(word) + r"(?![\w])", re.IGNORECASE
            )
            if not pattern.search(phrase):
                continue
            blanked = pattern.sub("_____", phrase, count=1)
            if "_____" not in blanked or blanked == phrase:
                continue
            # Faqat bitta so'zdan iborat matnda bo'sh joy qoldirish ma'nosiz.
            if len(blanked.replace("_", "").strip(" .:-–—")) < 3:
                continue
            cloze.append((blanked, word, phrase))
    rng.shuffle(cloze)
    for blanked, word, phrase in cloze:
        if len(questions) >= num_questions:
            break
        add(_build_question(
            f"Bo'sh joyni to'ldiring: {blanked}",
            word,
            _pick_distractors(word, pool, 3),
            f"To'g'ri javob: {word}. Mavzu: {phrase}.",
            rng,
        ))

    # 2) Mavzu tanlash savollari.
    if len(questions) < num_questions:
        phrase_pool = [p for p in phrases if p.lower() != title.lower()] or phrases
        for phrase in phrase_pool:
            if len(questions) >= num_questions:
                break
            others = [p for p in phrase_pool if p.lower() != phrase.lower()]
            rng.shuffle(others)
            distractors = others[:3]
            for generic in _GENERIC_PHRASES:
                if len(distractors) >= 3:
                    break
                if generic.lower() != phrase.lower():
                    distractors.append(generic)
            add(_build_question(
                f"Quyidagi variantlardan qaysi biri «{title}» mavzusiga oid?",
                phrase,
                distractors,
                f"«{phrase}» shu mavzu doirasidagi tushuncha.",
                rng,
            ))

    # 3) Yetarli bo'lmasa — turli shakldagi to'g'ri/noto'g'ri savollari.
    if len(questions) < num_questions:
        tf_templates = [
            lambda p: f"«{p}» — ushbu test mavzularidan biri.",
            lambda p: f"«{p}» mavzusi testda qamrab olingan.",
            lambda p: f"Testda «{p}» mavzusi bo'yicha savollar mavjud.",
            lambda p: f"«{p}» ushbu testning asosiy mavzularidan biri.",
            lambda p: f"Ushbu test «{p}» mavzusiga oid.",
            lambda p: f"«{p}» «{title}» mavzusi doirasidagi tushuncha.",
            lambda p: f"«{title}» mavzusi «{p}» tushunchasini o'z ichiga oladi.",
            lambda p: f"«{p}» bo'yicha savollar ushbu testda uchrashi mumkin.",
            lambda p: f"«{p}» — «{title}» mavzusiga tegishli tushuncha.",
            lambda p: f"«{p}» mavzusini bilish test savollariga javob berishda kerak bo'ladi.",
        ]
        for template in tf_templates:
            if len(questions) >= num_questions:
                break
            for phrase in phrases:
                if len(questions) >= num_questions:
                    break
                add({
                    "question": template(phrase),
                    "options": ["To'g'ri", "Noto'g'ri", "Aniqlanmagan", "Boshqa mavzu"],
                    "correctIndex": 0,
                    "explanation": f"«{phrase}» test mavzulari qatorida keltirilgan.",
                })

    return questions[:num_questions]


def _parse_quiz_json(result: str, num_questions: int) -> list:
    """AI javobidagi JSON massivni xavfsiz ajratib oladi."""
    if not result:
        return []
    try:
        start = result.find("[")
        end = result.rfind("]") + 1
        if start < 0 or end <= start:
            return []
        questions = json.loads(result[start:end])
        valid = []
        for q in questions:
            if not isinstance(q, dict):
                continue
            options = q.get("options")
            if not q.get("question") or not isinstance(options, list) or len(options) < 2:
                continue
            try:
                correct = int(q.get("correctIndex"))
            except (TypeError, ValueError):
                continue
            if correct < 0 or correct >= len(options):
                continue
            valid.append({
                "question": str(q.get("question")).strip(),
                "options": [str(o) for o in options[:4]],
                "correctIndex": correct,
                "explanation": str(q.get("explanation") or "").strip(),
            })
        return valid[:num_questions]
    except Exception as e:
        print(f"[AI] Quiz parse error: {e}")
        return []


def generate_lesson_quiz(title: str, text_content: str, num_questions: int = 10, topics: str = "") -> list:
    """Generate multiple-choice quiz questions for a lesson. Returns list of question dicts.
 
    `topics` — foydalanuvchi kiritgan aniq mavzular/mavzu ro'yxati (ixtiyoriy).
    Kiritilgan bo'lsa, AI savollari shu mavzularga qat'iy mos bo'lishi kerak.
    Gemini ishlamasa, kalitsiz zaxira generator ishlatiladi.
    """
    global LAST_SOURCE
    LAST_SOURCE = None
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
 
    prompt = f"""Quyidagi dars mavzusi bo'yicha AYNAN {num_questions} ta test savoli tuzib bering.
Har bir savolda AYNAN 4 ta variant bo'lsin, faqat 1 tasi to'g'ri bo'lsin.
Savollar o'zbek tilida, tushunarli va mavzuga mos bo'lsin.
 
Dars: {title}
{f"Matn: {content_snippet}" if text_content else ""}
{topics_block}

Javobni quyidagi JSON massiv ko'rinishida qaytaring (boshqa matn yozmang):
[
  {{
    "question": "Savol matni?",
    "options": ["A variant", "B variant", "C variant", "D variant"],
    "correctIndex": 0,
    "explanation": "Nima uchun to'g'ri javob shu — qisqa izoh"
  }}
]
correctIndex — to'g'ri variantning 0 dan 3 gacha indeksi."""

    result = call_ai(
        prompt,
        max_tokens=8000,
        json_mode=True,
        response_schema=QUIZ_SCHEMA,
    )
    questions = _parse_quiz_json(result, num_questions)
    if questions:
        return questions

    # Gemini va boshqa AI xizmatlari ishlamasa — kalitsiz zaxira generator.
    fallback_enabled = os.environ.get("AI_LOCAL_FALLBACK", "on").strip().lower()
    if fallback_enabled not in ("none", "off", "0", "false", "no", ""):
        local = generate_local_quiz(title, content_snippet, num_questions, topics)
        if local:
            LAST_SOURCE = "local"
            LAST_ERROR = {"status": None, "message": None}
            return local
    return []
 