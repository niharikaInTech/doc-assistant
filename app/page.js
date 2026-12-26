"use client";
import { useState } from "react";
import { upload } from "@vercel/blob/client";

const MAX_DOCS = 5;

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

async function readFile(file, setStatus) {
  if (/\.(png|jpe?g)$/i.test(file.name)) {
    setStatus(`Reading text in ${file.name}`);
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    try {
      const { data } = await worker.recognize(file);
      return await post("/api/py/text", { text: data.text });
    } finally {
      await worker.terminate();
    }
  }
  setStatus(`Uploading ${file.name}`);
  const { url } = await upload(file.name, file, {
    access: "public",
    handleUploadUrl: "/api/blob",
    contentType: /\.pdf$/i.test(file.name) ? "application/pdf" : "text/plain",
  });
  try {
    setStatus(`Analysing ${file.name}`);
    return await post("/api/py/process", { url, name: file.name });
  } finally {
    fetch("/api/blob", { method: "DELETE", body: JSON.stringify({ url }) });
  }
}

function Art() {
  return (
    <svg className="art" viewBox="0 0 240 160" aria-hidden="true">
      <circle cx="120" cy="80" r="74" fill="#e8e7ff" />
      <rect x="60" y="30" width="80" height="104" rx="10" fill="#fff" stroke="#4f52d9" strokeWidth="3" />
      <path d="M74 54h52M74 70h52M74 86h34" stroke="#b9bbf5" strokeWidth="6" strokeLinecap="round" />
      <path d="M122 76h66a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10h-42l-18 14v-14h-6a10 10 0 0 1-10-10V86a10 10 0 0 1 10-10z" fill="#4f52d9" />
      <path d="M134 99h.1M155 99h.1M176 99h.1" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

export default function Home() {
  const [docs, setDocs] = useState([]);
  const [chat, setChat] = useState([]);
  const [question, setQuestion] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const busy = status !== "";

  async function pick(e) {
    const files = [...e.target.files];
    e.target.value = "";
    setError("");
    let count = docs.length;
    const problems = [];
    for (const file of files) {
      try {
        if (count >= MAX_DOCS) throw new Error(`Limit of ${MAX_DOCS} files.`);
        if (!/\.(pdf|txt|png|jpe?g)$/i.test(file.name)) throw new Error("Use PDF, TXT, PNG or JPG.");
        if (file.size > 5 * 1024 * 1024) throw new Error("Larger than 5 MB.");
        const data = await readFile(file, setStatus);
        const id = crypto.randomUUID();
        const thumb = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
        setDocs((d) => [...d, { ...data, id, name: file.name, thumb }]);
        count++;
      } catch (err) {
        problems.push(`${file.name}: ${err.message}`);
      }
    }
    setError(problems.join(" "));
    setStatus("");
  }

  async function ask(q) {
    if (!q.trim() || !docs.length || busy) return;
    setError("");
    setStatus("Searching your files");
    try {
      const sections = docs.flatMap((d) => d.sections.map((s) => ({ ...s, doc: d.name })));
      const data = await post("/api/py/ask", { question: q, sections });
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
          Add files
          <small>PDF, TXT, PNG or JPG. Up to {MAX_DOCS} files, 5 MB each.</small>
          <input type="file" multiple accept=".pdf,.txt,.png,.jpg,.jpeg" onChange={pick} disabled={busy} />
        </label>
        {docs.map((d) => (
          <div className="card" key={d.id}>
            <h2>{d.thumb ? "🖼️" : "📄"} {d.name}</h2>
            {d.thumb && <img className="thumb" src={d.thumb} alt={`Uploaded ${d.name}`} />}
            <div className="chips">{d.keywords.map((k) => <button key={k} onClick={() => ask(`What does it say about ${k}?`)}>{k}</button>)}</div>
            <details><summary>Summary</summary><ul>{d.summary.map((s, i) => <li key={i}>{s}</li>)}</ul></details>
            <details><summary>Text preview</summary><p>{d.preview}</p></details>
            <button onClick={() => setDocs((all) => all.filter((x) => x.id !== d.id))} disabled={busy}>Remove</button>
          </div>
        ))}
      </aside>
      <section>
        <header>
          <h2>Chat</h2>
          <button onClick={() => setChat([])} disabled={!chat.length || busy}>Clear chat</button>
        </header>
        <div className="log" aria-live="polite">
          {!chat.length && <Art />}
          {!chat.length && <p className="empty">{docs.length ? "Ask a question or pick a keyword." : "Add a file to start."}</p>}
          {!chat.length && docs.length > 0 && (
            <div className="chips">
              {["What is this document about?", "What are the main points?", "Who are the people mentioned?"].map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}
            </div>
          )}
          {chat.map((m, i) => (
            <article key={i}>
              <p className="q">{m.q}</p>
              <p className="a">{m.answer}</p>
              {m.sources.map((s, j) => (
                <details key={j}>
                  <summary>{s.doc}{s.page ? `, page ${s.page}` : ""}{s.score ? `, similarity ${s.score}` : ""}</summary>
                  <blockquote><mark>{s.text}</mark></blockquote>
                </details>
              ))}
            </article>
          ))}
        </div>
        {status && <p role="status">{status}…</p>}
        {error && <p role="alert">{error}</p>}
        <form onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <input aria-label="Your question" placeholder="Ask about your files" value={question} onChange={(e) => setQuestion(e.target.value)} disabled={!docs.length} />
          <button className="send" disabled={!docs.length || busy || !question.trim()}>Ask</button>
        </form>
      </section>
    </main>
  );
}