"""Minimal Excel (.xlsx) / CSV / Word (.docx) reader and .xlsx writer.

Bu modul tashqi kutubxonalarsiz ishlaydi: `.xlsx` ham, `.docx` ham fayl
aslida ZIP arxiv bo'lgani uchun uni `zipfile` + `ElementTree` bilan o'qiymiz.
Eksport uchun ham xuddi shunday minimal `.xlsx` yasaymiz — Excel,
LibreOffice va Google Sheets uni muammosiz ochadi.
"""

from __future__ import annotations

import csv
import io
import re
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, timedelta

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS = {"a": MAIN_NS}

WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
WNS = {"w": WORD_NS}


def _col_index(ref: str) -> int:
    """'A1' -> 0, 'B2' -> 1, 'AA3' -> 26."""
    match = re.match(r"([A-Z]+)", (ref or "").upper())
    if not match:
        return 0
    value = 0
    for ch in match.group(1):
        value = value * 26 + (ord(ch) - 64)
    return value - 1


def _col_letter(index: int) -> str:
    """0 -> 'A', 25 -> 'Z', 26 -> 'AA'."""
    letters = ""
    index += 1
    while index:
        index, rem = divmod(index - 1, 26)
        letters = chr(65 + rem) + letters
    return letters


def _decode(data: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1251", "utf-16"):
        try:
            return data.decode(encoding)
        except (UnicodeDecodeError, LookupError):
            continue
    return data.decode("utf-8", errors="replace")


def _text_of(element) -> str:
    """Barcha <t> bolalarining matnini yig'ish."""
    if element is None:
        return ""
    return "".join(node.text or "" for node in element.iter(f"{{{MAIN_NS}}}t"))


def _read_xlsx(data: bytes) -> list[list[str]]:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()

        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            for item in root.findall("a:si", NS):
                shared_strings.append(_text_of(item))

        sheet_name = next(
            (name for name in names if re.match(r"xl/worksheets/sheet\d+\.xml$", name)),
            None,
        )
        if not sheet_name:
            return []

        root = ET.fromstring(archive.read(sheet_name))
        rows: list[list[str]] = []
        for row in root.findall(".//a:row", NS):
            cells: dict[int, str] = {}
            for cell in row.findall("a:c", NS):
                index = _col_index(cell.get("r", ""))
                cell_type = cell.get("t")
                value_node = cell.find("a:v", NS)

                if cell_type == "s" and value_node is not None:
                    try:
                        value = shared_strings[int(value_node.text or "0")]
                    except (ValueError, IndexError):
                        value = ""
                elif cell_type == "inlineStr":
                    value = _text_of(cell.find("a:is", NS))
                elif cell_type == "b" and value_node is not None:
                    value = "TRUE" if value_node.text == "1" else "FALSE"
                else:
                    value = (value_node.text if value_node is not None else "") or ""
                cells[index] = value

            if cells:
                rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
            else:
                rows.append([])
        return rows


def _read_csv(text: str) -> list[list[str]]:
    sample = text[:8192]
    comma = sample.count(",")
    semicolon = sample.count(";")
    tab = sample.count("\t")
    delimiter = ","
    if tab >= comma and tab >= semicolon and tab > 0:
        delimiter = "\t"
    elif semicolon > comma:
        delimiter = ";"

    try:
        return [list(row) for row in csv.reader(io.StringIO(text), delimiter=delimiter)]
    except csv.Error:
        return []


# ── Word (.docx) va matnli test fayllarini o'qish ─────────────────────────

_DIGIT_TO_LETTER = {"1": "A", "2": "B", "3": "C", "4": "D"}

_QUESTION_RE = re.compile(
    r"^\s*(?:savol|question)?\s*[№#]?\s*(\d{1,3})\s*[).:\-]\s*(.+)$", re.IGNORECASE
)
_QUESTION_PLAIN_RE = re.compile(
    r"^\s*(?:savol|question)\s*[:.\-)]\s*(.+)$", re.IGNORECASE
)
_OPTION_RE = re.compile(r"^\s*\(?([A-Da-d])\s*[).:\-]\s*(.+)$")
_ANSWER_RE = re.compile(
    r"^\s*(?:to'?g'?ri\s+)?(?:javob|answer)\s*[:.\-()\[\]]?\s*(?:\(?([A-Da-d])\)?|([1-4]))?\s*$",
    re.IGNORECASE,
)


def _parse_question_lines(text: str) -> list[list[str]]:
    """Matndan (Word paragraflari yoki .txt) test savollarini jadvalga aylantirish.

    Kutilgan ko'rinish:
        1. Savol matni?
        A) birinchi variant
        B) ikkinchi variant
        ...
        To'g'ri javob: A
    """
    rows: list[list[str]] = []
    current: dict | None = None

    def flush() -> None:
        nonlocal current
        if current and current["question"]:
            options = list(current["options"])[:4]
            while len(options) < 4:
                options.append("")
            rows.append([current["question"], *options, current["answer"] or ""])
        current = None

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue

        answer_match = _ANSWER_RE.match(line)
        if answer_match and current:
            letter, digit = answer_match.groups()
            value = letter or _DIGIT_TO_LETTER.get(digit or "", "")
            current["answer"] = value.upper()
            continue

        question_match = _QUESTION_RE.match(line)
        plain_match = None if question_match else _QUESTION_PLAIN_RE.match(line)
        if question_match or plain_match:
            flush()
            text_part = (question_match or plain_match).group(
                2 if question_match else 1
            )
            current = {
                "question": text_part.strip(),
                "options": [],
                "answer": "",
            }
            continue

        option_match = _OPTION_RE.match(line)
        if option_match and current:
            index = ord(option_match.group(1).upper()) - 65
            while len(current["options"]) <= index:
                current["options"].append("")
            current["options"][index] = option_match.group(2).strip()
            continue

        if current:
            # Savol yoki variant matnining davomi (ko'p qatorli yozuv)
            current["question"] = (current["question"] + " " + line).strip()

    flush()
    return rows


def _docx_paragraph_text(element) -> str:
    return "".join(node.text or "" for node in element.iter(f"{{{WORD_NS}}}t")).strip()


def _read_docx(data: bytes) -> list[list[str]]:
    """Word (.docx) fayldan qatorlarni o'qiydi.

    Avval jadval (<w:tbl>) qidiriladi — jadval bo'lsa xlsx kabi qatorlarga
    aylantiriladi. Jadval topilmasa, paragraflar matni test formati sifatida
    tahlil qilinadi (1. savol / A) variant / To'g'ri javob: A).
    """
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if "word/document.xml" not in archive.namelist():
            return []
        root = ET.fromstring(archive.read("word/document.xml"))

    table_rows: list[list[str]] = []
    for table in root.findall(".//w:tbl", WNS):
        for tr in table.findall("w:tr", WNS):
            cells = [
                _docx_paragraph_text(tc)
                for tc in tr.findall("w:tc", WNS)
            ]
            table_rows.append(cells)
    if table_rows:
        return table_rows

    paragraphs = [
        _docx_paragraph_text(p) for p in root.findall(".//w:p", WNS)
    ]
    return _parse_question_lines("\n".join(p for p in paragraphs if p))


def read_table(upload) -> list[list[str]]:
    """Fayl yuklamasini (xlsx / csv / tsv / docx / txt / md) jadval qatorlariga aylantirish."""
    name = (getattr(upload, "name", "") or "").lower()
    data = upload.read()

    if name.endswith(".docx"):
        try:
            return _read_docx(data)
        except (zipfile.BadZipFile, ET.ParseError, KeyError):
            return []
    if data[:2] == b"PK" or name.endswith(".xlsx"):
        try:
            return _read_xlsx(data)
        except (zipfile.BadZipFile, ET.ParseError, KeyError):
            return []
    if name.endswith(".xls"):
        # Eski binar .xls formatini o'qish uchun tashqi kutubxona kerak.
        return []
    if name.endswith((".txt", ".md")):
        return _parse_question_lines(_decode(data))
    return _read_csv(_decode(data))


def excel_date(value) -> str | None:
    """Excel serial sanasini (masalan 45566) ISO sanaga aylantirish."""
    text = str(value or "").strip()
    if not text:
        return None
    if re.fullmatch(r"\d+(\.0+)?", text):
        number = float(text)
        if 1 <= number <= 60000:
            return (date(1899, 12, 30) + timedelta(days=int(number))).isoformat()
    return None


def _xml_escape(value) -> str:
    text = "" if value is None else str(value)
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def rows_to_xlsx(rows: list[list]) -> bytes:
    """Jadvalni minimal, ammo to'g'ri `.xlsx` faylga aylantirish."""
    sheet_rows = []
    for row_index, row in enumerate(rows, start=1):
        cells = []
        for col_index, value in enumerate(row):
            ref = f"{_col_letter(col_index)}{row_index}"
            text = _xml_escape(value)
            cells.append(
                f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>'
            )
        sheet_rows.append(f'<row r="{row_index}">{"".join(cells)}</row>')

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<worksheet xmlns="{MAIN_NS}"><sheetData>{"".join(sheet_rows)}</sheetData></worksheet>'
    )

    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        "</Types>"
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="xl/workbook.xml"/>'
        "</Relationships>"
    )
    workbook = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<workbook xmlns="{MAIN_NS}" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="Oquvchilar" sheetId="1" r:id="rId1"/></sheets></workbook>'
    )
    workbook_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        'Target="worksheets/sheet1.xml"/>'
        "</Relationships>"
    )

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", content_types)
        archive.writestr("_rels/.rels", root_rels)
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", workbook_rels)
        archive.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    return buffer.getvalue()
