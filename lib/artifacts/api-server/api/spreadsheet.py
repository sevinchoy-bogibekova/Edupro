"""Minimal Excel (.xlsx) / CSV reader and .xlsx writer.

Bu modul tashqi kutubxonalarsiz ishlaydi: `.xlsx` fayl aslida ZIP
arxiv bo'lgani uchun uni `zipfile` + `ElementTree` bilan o'qiymiz.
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


def read_table(upload) -> list[list[str]]:
    """Fayl yuklamasini (xlsx / csv / tsv) jadval qatorlariga aylantirish."""
    name = (getattr(upload, "name", "") or "").lower()
    data = upload.read()

    if data[:2] == b"PK" or name.endswith(".xlsx"):
        try:
            return _read_xlsx(data)
        except (zipfile.BadZipFile, ET.ParseError, KeyError):
            return []
    if name.endswith(".xls"):
        # Eski binar .xls formatini o'qish uchun tashqi kutubxona kerak.
        return []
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
