
 
"""
Gemini AI utility for EduPro LMS.
Generates lesson summaries and quizzes using Google Gemini API.
"""
import os
import base64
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
POLLINATIONS_MODEL = os.environ.get("POLLINATIONS_MODEL", "openai-fast")
 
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
 
 
def _get_fallback_models(primary: str) -> list:
    """Asosiy model kvotasi tugasa, avtomatik sinanadigan yengil modellar."""
    raw = os.environ.get(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-flash-lite-latest",
    )
    models = []
    for model in [primary] + [m.strip() for m in raw.split(",") if m.strip()]:
        if model and model not in models:
            models.append(model)
    return models


def _gemini_model_request(
    key: str,
    model: str,
    parts: list,
    max_tokens: int = 2048,
    json_mode: bool = False,
    response_schema: dict = None,
    max_retries: int = 3,
    temperature: float = 0.7,
) -> str:
    global LAST_ERROR, _GEMINI_KEY_INVALID
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={key}"
    )
    generation_config = {
        "temperature": temperature,
        "maxOutputTokens": max_tokens,
    }
    if json_mode:
        generation_config["responseMimeType"] = "application/json"
    if response_schema:
        generation_config["responseSchema"] = response_schema
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": generation_config,
    }
    data = json.dumps(payload).encode("utf-8")

    RETRYABLE_CODES = {500, 503}
    attempt = 0
    while True:
        attempt += 1
        req = urllib.request.Request(
            url, data=data, headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                candidates = result.get("candidates", [])
                if candidates:
                    parts_out = candidates[0].get("content", {}).get("parts", [])
                    if parts_out:
                        return parts_out[0].get("text", "")
                finish_reason = (candidates[0].get("finishReason") if candidates else None)
                LAST_ERROR = {
                    "status": "empty_response",
                    "message": f"Gemini bo'sh javob qaytardi (finishReason={finish_reason})",
                    "model": model,
                }
                return ""
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            print(f"[AI] Gemini ({model}) HTTP error {e.code} (urinish {attempt}/{max_retries}): {body[:500]}")
            LAST_ERROR = {"status": e.code, "message": body[:300], "model": model}
            if e.code in (401, 403):
                _GEMINI_KEY_INVALID = True
            if e.code in RETRYABLE_CODES and attempt < max_retries:
                time.sleep(2 ** attempt)
                continue
            return ""
        except Exception as e:
            print(f"[AI] Gemini ({model}) error (urinish {attempt}/{max_retries}): {e}")
            LAST_ERROR = {"status": "exception", "message": str(e), "model": model}
            if attempt < max_retries:
                time.sleep(2 ** attempt)
                continue
            return ""


def _gemini_parts_request(
    parts: list,
    max_tokens: int = 2048,
    json_mode: bool = False,
    response_schema: dict = None,
    max_retries: int = 3,
    temperature: float = 0.7,
) -> str:
    """Gemini'ga tayyor `parts` (matn + rasm/PDF) yuboradi va javob matnini qaytaradi.

    Asosiy model kvotasi tugasa (429) yoki ishlamasa, avtomatik ravishda
    yengilroq Gemini modeliga o'tadi — sayt to'xtab qolmasligi uchun.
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

    last_error = None
    for model in _get_fallback_models(_get_model_name()):
        text = _gemini_model_request(
            key,
            model,
            parts,
            max_tokens=max_tokens,
            json_mode=json_mode,
            response_schema=response_schema,
            max_retries=max_retries,
            temperature=temperature,
        )
        if text:
            LAST_ERROR = {"status": None, "message": None}
            return text
        last_error = dict(LAST_ERROR or {})
        status = last_error.get("status")
        if status in ("invalid_key", "no_key", 401, 403) or _GEMINI_KEY_INVALID:
            return ""
        print(f"[AI] {model} ishlamadi (status={status}), keyingi model sinanadi...")
    if last_error:
        LAST_ERROR = last_error
    return ""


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

    500/503 xatolarda kutib qayta urinadi; 429 (kvota) bo'lsa zaxira
    modelga o'tadi. 400/403 kabi doimiy xatolarda to'xtaydi.
    """
    return _gemini_parts_request(
        [{"text": prompt}],
        max_tokens=max_tokens,
        json_mode=json_mode,
        response_schema=response_schema,
        max_retries=max_retries,
    )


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


# ── Fayl (rasm, PDF, Excel, Word, CSV, JSON...) import qilish ─────────
# Foydalanuvchi yuklagan har qanday fayldan savollarni ajratib olamiz va
# to'g'ri javobni sun'iy intellekt yordamida aniqlaymiz.

ANSWER_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "index": {"type": "INTEGER"},
            "correctIndex": {"type": "INTEGER"},
            "explanation": {"type": "STRING"},
        },
        "required": ["index", "correctIndex"],
    },
}

_IMPORT_FILLERS = ["Aniqlanmagan", "Boshqa variant", "Javob yo'q", "—"]


def _normalize_import_question(item: dict, max_options: int = 4):
    """AI qaytargan savolni 4 variantli, to'g'ri indeksli ko'rinishga keltiradi."""
    if not isinstance(item, dict):
        return None
    question = str(item.get("question") or "").strip()
    if not question:
        return None
    raw_options = item.get("options")
    if isinstance(raw_options, dict):
        raw_options = [raw_options.get(k, "") for k in ("A", "B", "C", "D")]
    if not isinstance(raw_options, list) or len(raw_options) < 2:
        return None
    options = [str(o or "").strip() for o in raw_options]
    try:
        correct = int(item.get("correctIndex"))
    except (TypeError, ValueError):
        correct = 0

    if len(options) > max_options:
        if 0 <= correct < max_options:
            options = options[:max_options]
        elif 0 <= correct < len(options):
            correct_value = options[correct]
            options = options[:max_options - 1] + [correct_value]
            correct = max_options - 1
        else:
            options = options[:max_options]
            correct = 0
    while len(options) < max_options:
        options.append("")
    if not any(options):
        return None
    for i in range(max_options):
        if options[i]:
            continue
        for filler in _IMPORT_FILLERS:
            if all(filler.lower() != o.lower() for o in options if o):
                options[i] = filler
                break
        else:
            options[i] = f"Variant {i + 1}"
    if correct < 0 or correct >= max_options:
        correct = 0
    return {
        "question": question,
        "options": options,
        "correctIndex": correct,
        "explanation": str(item.get("explanation") or "").strip(),
    }


def _parse_import_quiz_json(result: str, max_questions: int = 100) -> list:
    if not result:
        return []
    try:
        start = result.find("[")
        end = result.rfind("]") + 1
        if start < 0 or end <= start:
            return []
        raw = json.loads(result[start:end])
        if not isinstance(raw, list):
            return []
        questions = []
        for item in raw:
            normalized = _normalize_import_question(item)
            if normalized:
                questions.append(normalized)
            if len(questions) >= max_questions:
                break
        return questions
    except Exception as e:
        print(f"[AI] Import quiz parse error: {e}")
        return []


def extract_quiz_from_file(
    file_name: str,
    mime_type: str = "",
    data: bytes = b"",
    text_content: str = "",
    media: list = None,
    subject_hint: str = "",
    title_hint: str = "",
    max_questions: int = 100,
) -> list:
    """Fayl (rasm/PDF) yoki matndan savollarni AI orqali ajratib oladi.

    - Rasm va PDF uchun Gemini'ga fayl inlineData sifatida yuboriladi.
    - Word ichidagi rasmlar `media` orqali alohida yuboriladi.
    - Excel/CSV/Word/matn/JSON dan olingan matn promptga qo'shiladi.
    - AI har bir savolning to'g'ri javobini o'zi aniqlaydi (faylda
      ko'rsatilgan bo'lsa o'shanga tayanadi).
    """
    global LAST_SOURCE, LAST_ERROR
    parts = []
    budget = 10 * 1024 * 1024
    if data and mime_type and len(data) <= 12 * 1024 * 1024:
        parts.append({
            "inlineData": {
                "mimeType": mime_type,
                "data": base64.b64encode(data).decode("ascii"),
            }
        })
        budget -= len(data)
    for item in (media or []):
        try:
            mime, blob = item
        except (TypeError, ValueError):
            continue
        if not blob or len(blob) > budget or budget <= 0:
            continue
        parts.append({
            "inlineData": {
                "mimeType": mime,
                "data": base64.b64encode(blob).decode("ascii"),
            }
        })
        budget -= len(blob)

    text_content = (text_content or "").strip()
    if not parts and not text_content:
        LAST_ERROR = {"status": "empty_file", "message": "Fayldan matn yoki rasm topilmadi"}
        return []

    context_lines = []
    if subject_hint:
        context_lines.append(f"Fan: {subject_hint}")
    if title_hint:
        context_lines.append(f"Test nomi: {title_hint}")
    context_block = "\n".join(context_lines)

    prompt = f"""Siz o'quv markazi uchun test tayyorlovchi yordamchisiz.

Vazifa: ilova qilingan fayl (rasm, PDF, Word sahifalari) yoki quyidagi matn ichidan BARCHA test savollarini topib, JSON massiv ko'rinishida qaytaring.

Qoidalar:
1. Faylda nechta savol bo'lsa, hammasini ajratib oling — yangi savol o'ylab topmang va mavjud savollarni tashlab ketmang.
2. Har bir savolda aynan 4 ta variant bo'lsin. Faylda 4 tadan kam variant bo'lsa, mazmunan mos va noto'g'ri variantlar bilan 4 taga to'ldiring; 4 tadan ko'p bo'lsa, eng mos 4 tasini tanlang.
3. To'g'ri javobni aniqlash:
   - Agar faylda to'g'ri javob ko'rsatilgan bo'lsa (masalan «To'g'ri javob: B», yashil rang, doira, yulduzcha, * yoki boshqa belgi), o'sha variantni tanlang.
   - Agar to'g'ri javob ko'rsatilmagan bo'lsa, savol mazmuni va fanga oid bilimlaringizga tayanib to'g'ri variantni o'zingiz aniqlang.
4. correctIndex: 0 = A, 1 = B, 2 = C, 3 = D.
5. Savol matni va variantlarni fayldagi tilda, imlo va mazmunini o'zgartirmasdan yozing. Variantlar matnidan «A)», «B)», «C)», «D)» kabi harf belgilarini olib tashlang — "options" ichida faqat variant matnining o'zi bo'lsin.
6. Har bir savol uchun qisqa "explanation" (nega shu javob to'g'ri ekani) yozing.
{context_block}

Javobni FAQAT JSON massiv sifatida qaytaring, boshqa matn yozmang:
[
  {{"question": "Savol matni?", "options": ["A variant", "B variant", "C variant", "D variant"], "correctIndex": 0, "explanation": "Qisqa izoh"}}
]

Fayl nomi: {file_name or "fayl"}
"""
    if text_content:
        snippet = text_content[:120000]
        prompt += f"\nFayldan ajratib olingan matn:\n{snippet}\n"
    parts.append({"text": prompt})

    result = _gemini_parts_request(
        parts,
        max_tokens=16384,
        json_mode=True,
        response_schema=QUIZ_SCHEMA,
        temperature=0.2,
    )
    questions = _parse_import_quiz_json(result, max_questions=max_questions)
    if questions:
        LAST_SOURCE = "gemini"
        LAST_ERROR = {"status": None, "message": None}
        return questions
    LAST_SOURCE = None
    if LAST_ERROR.get("status") is None:
        LAST_ERROR = {"status": "no_questions", "message": "Faylda test savollari topilmadi"}
    return []


def determine_correct_answers(
    questions: list,
    subject_hint: str = "",
    title_hint: str = "",
) -> dict:
    """Savollar ro'yxati uchun to'g'ri javoblarni AI orqali aniqlaydi.

    Qaytaradi: {savol_indeksi (0-based): {"correctIndex": int, "explanation": str}}
    """
    global LAST_SOURCE, LAST_ERROR
    if not questions:
        return {}
    lines = []
    for idx, q in enumerate(questions):
        question = str(q.get("question") or "").strip()
        options = [str(o or "").strip() for o in (q.get("options") or [])]
        lines.append(f"{idx}. {question}")
        for oi, opt in enumerate(options[:4]):
            lines.append(f"   {chr(65 + oi)}) {opt}")
    subject_line = f"Fan: {subject_hint}" if subject_hint else ""
    title_line = f"Test nomi: {title_hint}" if title_hint else ""
    prompt = f"""Quyidagi test savollarining har biri uchun to'g'ri variantni aniqlang.
{subject_line}
{title_line}

Savollar:
{chr(10).join(lines)}

Qoidalar:
- Har bir savol uchun faqat bitta to'g'ri javob tanlang.
- correctIndex: 0 = A, 1 = B, 2 = C, 3 = D.
- "index" — savolning yuqoridagi raqami (0 dan boshlanadi).
- Har bir savol uchun qisqa izoh yozing.

Javobni FAQAT JSON massiv sifatida qaytaring:
[{{"index": 0, "correctIndex": 0, "explanation": "Nega shu javob to'g'ri"}}]"""
    result = _gemini_parts_request(
        [{"text": prompt}],
        max_tokens=8192,
        json_mode=True,
        response_schema=ANSWER_SCHEMA,
        temperature=0.1,
    )
    if not result:
        return {}
    try:
        start = result.find("[")
        end = result.rfind("]") + 1
        if start < 0 or end <= start:
            return {}
        raw = json.loads(result[start:end])
        mapping = {}
        for item in raw if isinstance(raw, list) else []:
            if not isinstance(item, dict):
                continue
            idx = item.get("index")
            if idx is None:
                idx = item.get("questionIndex")
            if idx is None and item.get("questionNumber") is not None:
                try:
                    idx = int(item.get("questionNumber")) - 1
                except (TypeError, ValueError):
                    idx = None
            if idx is None:
                continue
            try:
                idx = int(idx)
                correct = int(item.get("correctIndex"))
            except (TypeError, ValueError):
                continue
            options = questions[idx].get("options") if 0 <= idx < len(questions) else None
            max_index = len(options) - 1 if isinstance(options, list) and options else 3
            if correct < 0 or correct > min(max_index, 3):
                continue
            mapping[idx] = {
                "correctIndex": correct,
                "explanation": str(item.get("explanation") or "").strip(),
            }
        if mapping:
            LAST_SOURCE = "gemini"
            LAST_ERROR = {"status": None, "message": None}
        return mapping
    except Exception as e:
        print(f"[AI] Answer determine parse error: {e}")
        return {}
 