import csv
import io
import logging
import os
from typing import Optional

from langchain_text_splitters import RecursiveCharacterTextSplitter

logger = logging.getLogger(__name__)

# Shared text splitter
_splitter = RecursiveCharacterTextSplitter(
    chunk_size=500,
    chunk_overlap=100,
    length_function=len,
    is_separator_regex=False,
)


class DocumentLoaderService:
    """Load various document formats and split them into chunks."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def load_and_chunk(
        self,
        file_path: str,
        filename: str,
        department: str,
        category: str,
    ) -> list[dict]:
        """Load a file and return a list of chunk dicts.

        Each chunk dict has the structure::

            {
                "text": str,
                "metadata": {
                    "source_file": str,
                    "department": str,
                    "category": str,
                    "page": int | None,
                    "chunk_index": int,
                }
            }
        """
        ext = os.path.splitext(filename)[1].lower()

        if ext == ".pdf":
            raw_pages = self._load_pdf(file_path)
        elif ext in (".xlsx", ".xls"):
            raw_pages = self._load_xlsx(file_path)
        elif ext == ".csv":
            raw_pages = self._load_csv(file_path)
        elif ext == ".docx":
            raw_pages = self._load_docx(file_path)
        elif ext in (".txt", ".md"):
            raw_pages = self._load_text(file_path)
        else:
            logger.warning(f"Unsupported file extension '{ext}'. Attempting plain-text load.")
            raw_pages = self._load_text(file_path)

        chunks: list[dict] = []
        chunk_index = 0

        for page_num, text in raw_pages:
            if not text or not text.strip():
                continue

            splits = _splitter.split_text(text)
            for split_text in splits:
                if not split_text.strip():
                    continue
                chunks.append(
                    {
                        "text": split_text,
                        "metadata": {
                            "source_file": filename,
                            "department": department,
                            "category": category,
                            "page": page_num,
                            "chunk_index": chunk_index,
                        },
                    }
                )
                chunk_index += 1

        logger.info(f"Loaded '{filename}': {len(chunks)} chunks created.")
        return chunks

    # ------------------------------------------------------------------
    # Private loaders – each returns list[(page_number | None, text)]
    # ------------------------------------------------------------------

    def _load_pdf(self, file_path: str) -> list[tuple[Optional[int], str]]:
        try:
            from pypdf import PdfReader
        except ImportError:
            logger.error("pypdf is not installed. Cannot read PDF files.")
            return []

        pages: list[tuple[Optional[int], str]] = []
        try:
            reader = PdfReader(file_path)
            for i, page in enumerate(reader.pages, start=1):
                text = page.extract_text() or ""
                pages.append((i, text))
        except Exception as e:
            logger.error(f"PDF load error for '{file_path}': {e}")
        return pages

    def _load_xlsx(self, file_path: str) -> list[tuple[Optional[int], str]]:
        try:
            import openpyxl
        except ImportError:
            logger.error("openpyxl is not installed. Cannot read XLSX files.")
            return []

        pages: list[tuple[Optional[int], str]] = []
        try:
            wb = openpyxl.load_workbook(file_path, data_only=True)
            for sheet_index, sheet in enumerate(wb.worksheets, start=1):
                rows: list[str] = []
                for row in sheet.iter_rows(values_only=True):
                    row_text = "\t".join(
                        str(cell) if cell is not None else "" for cell in row
                    )
                    if row_text.strip():
                        rows.append(row_text)
                text = "\n".join(rows)
                pages.append((sheet_index, text))
        except Exception as e:
            logger.error(f"XLSX load error for '{file_path}': {e}")
        return pages

    def _load_csv(self, file_path: str) -> list[tuple[Optional[int], str]]:
        pages: list[tuple[Optional[int], str]] = []
        try:
            with open(file_path, newline="", encoding="utf-8-sig") as f:
                reader = csv.reader(f)
                rows = ["\t".join(row) for row in reader if any(cell.strip() for cell in row)]
            text = "\n".join(rows)
            pages.append((None, text))
        except UnicodeDecodeError:
            try:
                with open(file_path, newline="", encoding="cp949") as f:
                    reader = csv.reader(f)
                    rows = ["\t".join(row) for row in reader if any(cell.strip() for cell in row)]
                text = "\n".join(rows)
                pages.append((None, text))
            except Exception as e:
                logger.error(f"CSV load error for '{file_path}': {e}")
        except Exception as e:
            logger.error(f"CSV load error for '{file_path}': {e}")
        return pages

    def _load_docx(self, file_path: str) -> list[tuple[Optional[int], str]]:
        try:
            from docx import Document
        except ImportError:
            logger.error("python-docx is not installed. Cannot read DOCX files.")
            return []

        pages: list[tuple[Optional[int], str]] = []
        try:
            doc = Document(file_path)
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            text = "\n".join(paragraphs)
            pages.append((None, text))
        except Exception as e:
            logger.error(f"DOCX load error for '{file_path}': {e}")
        return pages

    def _load_text(self, file_path: str) -> list[tuple[Optional[int], str]]:
        pages: list[tuple[Optional[int], str]] = []
        for encoding in ("utf-8-sig", "utf-8", "cp949", "latin-1"):
            try:
                with open(file_path, "r", encoding=encoding) as f:
                    text = f.read()
                pages.append((None, text))
                break
            except UnicodeDecodeError:
                continue
            except Exception as e:
                logger.error(f"Text load error for '{file_path}': {e}")
                break
        return pages
