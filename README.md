# Mini AI Document Assistant

Upload a PDF or TXT file, ask questions, and see the sentences each answer came from.

## Deploy
1. Push this folder to GitHub and import it in Vercel.
2. In the Vercel project, under Storage, create a **public** Blob store and connect it.
   Check that `BLOB_READ_WRITE_TOKEN` appears in the environment variables.
3. Redeploy.

## Run locally (after deploying once)
    npm install
    npx vercel link && npx vercel env pull .env.local
    pip install -r requirements.txt uvicorn
    uvicorn api.index:app --reload      # terminal 1
    npm run dev                         # terminal 2

## How TF-IDF and cosine similarity are used
1. Text is extracted by paragraph (PyMuPDF), then split into sentences with page numbers.
2. Words are lowercased, stop words removed and plural "s" trimmed.
3. TF-IDF gives a word more weight if it is frequent in a sentence but rare across sentences.
4. The question is turned into a vector using the same vocabulary.
5. Cosine similarity measures the angle between the question and each sentence vector (0 to 1).
6. Up to 3 sentences scoring at least 0.15, and close to the best score, form the answer.

The summary ranks sentences by their TF-IDF word weights. Broad questions use this ranking.

## Choices
Regex splitting and scikit-learn stop words replace NLTK, so no data downloads are needed.
Plain CSS is used for styling. Vercel Blob avoids the 4.5 MB request limit of functions.

## Limitations
- No understanding of synonyms or meaning, only shared words.
- Answers are copied sentences, not rewritten ones.
- A question sharing a word with unrelated text can get a wrong match.
- People detection uses simple patterns: it misses names and can pick up non-names.
- English only. No OCR. No follow-up context.
- TXT files have no page numbers; length is capped at 90,000 characters.
- Uploaded files are briefly stored at a public, random URL before deletion.
  The upload endpoint has no login, so do not use it for private documents.
