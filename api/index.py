import re
from urllib.parse import urlparse
from urllib.request import urlopen

import fitz  # PyMuPDF
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

app = FastAPI()
MAX_BYTES, MAX_PAGES, THRESHOLD = 5 * 1024 * 1024, 30, 0.15
NOT_FOUND = "I couldn't find this information in the uploaded document."


class Doc(BaseModel):
    url: str
    name: str


class Question(BaseModel):
    question: str
    sections: list[dict]


def tokens(text):
    """Lowercase words, drop stop words, trim plural 's'."""
    words = re.findall(r"[a-z0-9]+", text.lower())
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w
            for w in words if w not in ENGLISH_STOP_WORDS]


def tfidf(texts):
    vec = TfidfVectorizer(analyzer=tokens)
    return vec, vec.fit_transform(texts)


def split(paragraph, page):
    paragraph = re.sub(r"(\w)-\n(\w)", r"\1\2", paragraph)  # rejoin hyphenated words
    out = []
    for part in re.split(r"[•●▪]", paragraph):
        part = " ".join(part.split())
        for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", part):
            if len(s) > 15:
                out.append({"text": s, "page": page, "paragraph": " ".join(paragraph.split())})
    return out


def ranked(sections, n):
    """Score each sentence by the average TF-IDF weight of its words."""
    _, m = tfidf([s["text"] for s in sections])
    scores = [m[i].sum() / max(m[i].nnz, 1) * min(m[i].nnz, 12) for i in range(len(sections))]
    best = sorted(range(len(sections)), key=lambda i: -scores[i])[:n]
    return [sections[i] for i in sorted(best)]


def keywords(sections, n=8):
    vec, m = tfidf([s["text"] for s in sections])
    totals = m.sum(axis=0).A1
    words = vec.get_feature_names_out()
    return [words[i] for i in totals.argsort()[::-1] if len(words[i]) > 2][:n]


class Text(BaseModel):
    text: str


def result(sections):
    if not sections or not any(tokens(s["text"]) for s in sections):
        raise HTTPException(400, "No readable text found.")
    return {
        "sections": sections,
        "preview": " ".join(s["text"] for s in sections)[:1500],
        "summary": [s["text"] for s in ranked(sections, 8)],
        "keywords": keywords(sections),
    }


@app.post("/api/py/text")
def from_text(t: Text):
    """Text read from an image by OCR in the browser."""
    return result([s for p in re.split(r"\n\s*\n", t.text[:90000]) for s in split(p, None)])


@app.post("/api/py/process")
def process(doc: Doc):
    url = urlparse(doc.url)
    # Only fetch from our file store, never from arbitrary addresses
    if url.scheme != "https" or not (url.hostname or "").endswith(".public.blob.vercel-storage.com"):
        raise HTTPException(400, "Invalid file location.")
    with urlopen(doc.url, timeout=20) as res:
        data = res.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(400, "The file is larger than 5 MB.")

    name = doc.name.lower()
    if name.endswith(".pdf"):
        try:
            pdf = fitz.open(stream=data, filetype="pdf")
            if pdf.needs_pass:
                raise ValueError
            count = pdf.page_count
        except Exception:
            raise HTTPException(400, "This PDF is damaged or password protected.")
        if count > MAX_PAGES:
            raise HTTPException(400, f"The PDF has {count} pages. The limit is {MAX_PAGES}.")
        sections = [s for i, page in enumerate(pdf, 1)
                    for block in page.get_text("blocks") if block[6] == 0
                    for s in split(block[4], i)]
    elif name.endswith(".txt"):
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise HTTPException(400, "Save the text file as UTF-8 and upload it again.")
        if len(text) > MAX_PAGES * 3000:  # assumption: about 3000 characters per page
            raise HTTPException(400, "The text file is longer than about 30 pages.")
        sections = [s for p in re.split(r"\n\s*\n", text) for s in split(p, None)]
    else:
        raise HTTPException(400, "Upload a PDF or TXT file.")

    return result(sections)


def people(sections):
    """Simple rule: a title followed by a name, or a name next to a speaking verb or role."""
    name = r"[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}"
    patterns = [
        rf"\b(?:Mr|Mrs|Ms|Dr|Prof)\.? ({name})",
        rf"\b([A-Z][a-z]+ [A-Z][a-z]+)(?=,? (?:said|says|wrote|is|was|the (?:CEO|founder|manager|director)))",
        rf"\b(?:by|Name:|Author:) ([A-Z][a-z]+ [A-Z][a-z]+)",
    ]
    found = {}
    for s in sections:
        # split() leaves "Dr." at a sentence end, so search the whole paragraph
        for p in patterns:
            for match in re.findall(p, s["paragraph"]):
                found.setdefault(match, s)
    return found


@app.post("/api/py/ask")
def ask(q: Question):
    sections = q.sections
    text = q.question.strip().lower()
    if not sections or not text:
        raise HTTPException(400, "Upload a document and type a question.")

    if re.search(r"summar|main (points|ideas)|key points|overview|(this|the) (document|file|pdf) about\??$", text):
        docs = dict.fromkeys(x.get("doc") for x in sections)
        sources = [x for d in docs
                   for x in ranked([y for y in sections if y.get("doc") == d], 5 if "point" in text else 3)]
        return {"answer": " ".join(s["text"] for s in sources), "sources": sources}

    if re.search(r"\b(who are|which people|people|persons|names)\b.*\b(mentioned|document|named)\b", text):
        found = people(sections)
        if found:
            return {"answer": "People mentioned: " + ", ".join(found), "sources": list(found.values())[:8]}
        return {"answer": NOT_FOUND, "sources": []}

    # TF-IDF vectors for every sentence, then the question in the same vector space
    vec, matrix = tfidf([s["text"] for s in sections])
    scores = cosine_similarity(vec.transform([q.question]), matrix)[0]
    # Also use the surrounding paragraph, so context counts towards the match
    pvec, pmatrix = tfidf([x["paragraph"] for x in sections])
    scores = 0.7 * scores + 0.3 * cosine_similarity(pvec.transform([q.question]), pmatrix)[0]

    terms = set(tokens(q.question))

    def rank(i):
        """Similarity, plus a bonus for sentences that define what was asked."""
        text = sections[i]["text"]
        is_definition = re.search(r"\b(is|are|refers to|means|defined as)\b", text)
        bonus = 0.15 if is_definition and terms & set(tokens(text)[:6]) else 0
        return scores[i] + bonus

    matches = [i for i in range(len(sections)) if scores[i] >= THRESHOLD]
    used, sources = set(), []
    for i in sorted(matches, key=rank, reverse=True):
        if i in used or len(sources) == 3:
            continue
        # One sentence before the match and four after it, on the same page
        window = [j for j in range(max(0, i - 1), min(len(sections), i + 5))
                  if j not in used and sections[j]["page"] == sections[i]["page"]
                  and sections[j].get("doc") == sections[i].get("doc")]
        used.update(window)
        passage = " ".join(sections[j]["text"] for j in window)
        sources.append({**sections[i], "text": passage, "score": round(float(scores[i]), 2)})

    if not sources:
        return {"answer": NOT_FOUND, "sources": []}
    return {"answer": "\n\n".join(s["text"] for s in sources), "sources": sources}