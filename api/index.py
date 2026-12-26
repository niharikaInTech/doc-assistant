* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.6 system-ui, sans-serif; color: #182230; background: #eef1f8; }
main { display: grid; grid-template-columns: minmax(280px, 1fr) 2fr; gap: 16px; padding: 16px; height: 100dvh; }
aside { overflow: auto; overflow-wrap: anywhere; }
section, .card { background: #fff; border-radius: 16px; box-shadow: 0 2px 12px #1822301a; }
section { display: flex; flex-direction: column; min-height: 0; padding: 20px; }
h1 { margin-top: 0; font-size: 1.5rem; color: #3538a8; }
h2 { font-size: 1.05rem; margin: 0 0 8px; }
header { display: flex; justify-content: space-between; align-items: center; }
.card { padding: 16px; margin-top: 12px; }
.drop { display: block; padding: 20px; border: 2px dashed #4f52d9; border-radius: 16px; font-weight: 600; cursor: pointer; }
.drop small { display: block; font-weight: 400; }
.drop input { margin-top: 8px; max-width: 100%; }
.log { flex: 1; overflow: auto; overflow-wrap: anywhere; }
.empty { color: #5b6578; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
input, button { font: inherit; padding: 8px 14px; border: 1px solid #c9d0e0; border-radius: 10px; background: #fff; color: inherit; }
button { cursor: pointer; }
button:disabled { opacity: .5; cursor: default; }
.chips button { border-radius: 99px; background: #eeefff; font-size: .9rem; padding: 3px 12px; }
.send { background: #4f52d9; color: #fff; }
.q { width: fit-content; max-width: 85%; margin-left: auto; padding: 8px 16px; border-radius: 16px 16px 4px 16px; background: #4f52d9; color: #fff; }
.a { white-space: pre-line; background: #f3f5fa; padding: 12px 16px; border-radius: 4px 16px 16px 16px; }
summary { cursor: pointer; color: #3538a8; }
blockquote { margin: 8px 0; }
mark { background: #ffeb99; }
form { display: flex; gap: 8px; }
form input { flex: 1; min-width: 0; }
[role="alert"] { color: #b3261e; }
@media (max-width: 720px) {
  main { display: block; height: auto; }
  section { margin-top: 16px; min-height: 70dvh; }
}