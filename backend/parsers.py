from pathlib import Path

def extract_text(filepath: str, filename: str) -> str:
    """Extract raw text from any supported file format."""
    ext  = Path(filename).suffix.lower()
    text = ""
    try:
        if ext == ".pdf":
            import pypdf
            reader = pypdf.PdfReader(filepath)
            text   = "\n".join(p.extract_text() or "" for p in reader.pages)

        elif ext == ".docx":
            import docx as python_docx
            doc  = python_docx.Document(filepath)
            parts = []
            for p in doc.paragraphs:
                if p.text.strip():
                    parts.append(p.text)
            for table in doc.tables:
                for row in table.rows:
                    parts.append("\t".join(c.text for c in row.cells))
            text = "\n".join(parts)

        elif ext in (".xlsx", ".xls"):
            import openpyxl
            wb = openpyxl.load_workbook(filepath, data_only=True)
            for sheet_name in wb.sheetnames:
                ws   = wb[sheet_name]
                text += f"\n\n[Sheet: {sheet_name}]\n"
                for row in ws.iter_rows(values_only=True):
                    text += "\t".join(str(c) if c is not None else "" for c in row) + "\n"

        elif ext == ".csv":
            with open(filepath, encoding="utf-8", errors="ignore") as f:
                text = f.read()

        elif ext == ".txt":
            with open(filepath, encoding="utf-8", errors="ignore") as f:
                text = f.read()

        elif ext == ".json":
            import json
            with open(filepath, encoding="utf-8") as f:
                data = json.load(f)
            text = json.dumps(data, indent=2, ensure_ascii=False)

        elif ext == ".pptx":
            import pptx as python_pptx
            prs = python_pptx.Presentation(filepath)
            for i, slide in enumerate(prs.slides):
                text += f"\n[Slide {i+1}]\n"
                for shape in slide.shapes:
                    if hasattr(shape, "text_frame"):
                        text += shape.text_frame.text + "\n"

        elif ext in (".png", ".jpg", ".jpeg", ".tiff", ".bmp", ".webp"):
            import pytesseract
            from PIL import Image
            img  = Image.open(filepath)
            text = pytesseract.image_to_string(img)

        elif ext == ".md":
            with open(filepath, encoding="utf-8", errors="ignore") as f:
                text = f.read()

    except Exception as e:
        text = f"[Parse error for {filename}: {e}]"

    return text.strip()


SUPPORTED_EXTENSIONS = {
    ".pdf", ".docx", ".xlsx", ".xls", ".csv", ".txt",
    ".json", ".pptx", ".png", ".jpg", ".jpeg", ".tiff",
    ".bmp", ".webp", ".md"
}

def is_supported(filename: str) -> bool:
    return Path(filename).suffix.lower() in SUPPORTED_EXTENSIONS
