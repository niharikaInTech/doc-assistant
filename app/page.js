"use client";
import { useState } from "react";
import { upload } from "@vercel/blob/client";

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "The server could not complete the request. Try again.");
  return data;
}

export default function Home() {
  const [doc, setDoc] = useState(null);
  const [chat, setChat] = useState([]);
  const [question, setQuestion] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const busy = status !== "";

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!/\.(pdf|txt)$/i.test(file.name)) return setError("Upload a PDF or TXT file.");
    if (file.size > 5 * 1024 * 1024) return setError("The file is larger than 5 MB.");
    let url;
    try {
      setStatus("Uploading");
      ({ url } = await upload(file.name, file, {
        access: "public",
        handleUploadUrl: "/api/blob",
        contentType: /\.pdf$/i.test(file.name) ? "application/pdf" : "text/plain",
      }));
      setStatus("Reading the document");
      const data = await post("/api/py/process", { url, name: file.name });
      setDoc({ ...data, name: file.name });
      setChat([]);
    } catch (err) {
      setError(err.message);
    } finally {
      if (url) fetch("/api/blob", { method: "DELETE", body: JSON.stringify({ url }) });
      setStatus("");
    }
  }

  async function ask(e) {
    e.preventDefault();
    const q = question.trim();
    if (!q || !doc || busy) return;
    setError("");
    setStatus("Searching the document");
    try {
      const data = await post("/api/py/ask", { question: q, sections: doc.sections });
      setChat((c) => [...c, { q, ...data }]);
      setQuestion("");
    } catch (err) {
      setError(err.message);
    } finally {
      setStatus("");
    }
  }

  return (
    <main>
      <aside>
        <h1>Document Assistant</h1>
        <label className="drop">
          {doc ? "Replace document" : "Choose a document"}
          <small>PDF or TXT, up to 5 MB and 30 pages</small>
          <input type="file" accept=".pdf,.txt" onChange={pick} disabled={busy} />
        </label>
        {doc && (
          <>
            <h2>{doc.name}</h2>
            <p>Ready to answer questions.</p>
            <h3>Summary</h3>
            <ul>{doc.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
            <h3>Keywords</h3>
            <p>{doc.keywords.join(", ")}</p>
            <details><summary>Text preview</summary><p>{doc.preview}</p></details>
          </>
        )}
      </aside>
      <section>
        <header>
          <h2>Questions</h2>
          <button onClick={() => setChat([])} disabled={!chat.length || busy}>Clear chat</button>
        </header>
        <div className="log" aria-live="polite">
          {!chat.length && <p>{doc ? "Ask something, such as “What is this document about?”" : "Upload a document to start asking questions."}</p>}
          {chat.map((m, i) => (
            <article key={i}>
              <p className="q">{m.q}</p>
              <p>{m.answer}</p>
              {m.sources.map((s, j) => (
                <details key={j}>
                  <summary>
                    Source {j + 1}{s.page ? `, page ${s.page}` : ""}{s.score ? `, similarity ${s.score}` : ""}
                  </summary>
                  <blockquote><mark>{s.text}</mark></blockquote>
                  <p>Full paragraph: {s.paragraph}</p>
                </details>
              ))}
            </article>
          ))}
        </div>
        {status && <p role="status">{status}…</p>}
        {error && <p role="alert">{error}</p>}
        <form onSubmit={ask}>
          <input aria-label="Your question" placeholder="Ask about the document" value={question} onChange={(e) => setQuestion(e.target.value)} disabled={!doc} />
          <button disabled={!doc || busy || !question.trim()}>Ask</button>
        </form>
      </section>
    </main>
  );
}
