// ChatGPT "widgets" (calculators, cards, sliders) arrive as a small program in the reply text:
//   {@body const [minutes,setMinutes]=DIL.useState("23")}  <card><title>..</title><slider .../></card>
// This turns that program into plain text with the numbers worked out, e.g. "Estimated clips: 276".
// A tiny arithmetic reader is used (no eval, which extensions may not use).
(() => {
  const CV = (globalThis.CV = globalThis.CV || {});

  // ---- expression reader: numbers, strings, names, + - * / % || && ?: comparisons, Math.x(), Number(), .toFixed()
  function evalExpr(src, vars) {
    const t = []; const re = /\s*(?:(\d+\.?\d*|\.\d+)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_$][\w$]*)|(\|\||&&|===|!==|==|!=|<=|>=|[-+*/%(),.?:<>!]))/y;
    let m, pos = 0; re.lastIndex = 0;
    while (pos < src.length && (m = re.exec(src))) { pos = re.lastIndex; t.push(m[1] !== undefined ? { n: +m[1] } : m[2] ? { s: m[2].slice(1, -1) } : m[3] ? { id: m[3] } : { op: m[4] }); }
    if (src.slice(pos).trim()) throw new Error('syntax');
    let i = 0;
    const peek = () => t[i], op = (o) => t[i] && t[i].op === o && (i++, true);
    const num = (v) => (typeof v === 'number' ? v : v === '' || v == null ? 0 : Number(v));
    const FN = {
      'Math.ceil': (a) => Math.ceil(num(a[0])), 'Math.floor': (a) => Math.floor(num(a[0])), 'Math.round': (a) => Math.round(num(a[0])),
      'Math.max': (a) => Math.max(...a.map(num)), 'Math.min': (a) => Math.min(...a.map(num)), 'Math.abs': (a) => Math.abs(num(a[0])),
      Number: (a) => num(a[0]), parseFloat: (a) => parseFloat(a[0]) || 0, parseInt: (a) => parseInt(a[0], 10) || 0, String: (a) => String(a[0])
    };
    function primary() {
      const k = t[i++]; if (!k) throw new Error('eof');
      let v;
      if (k.n !== undefined) v = k.n; else if (k.s !== undefined) v = k.s;
      else if (k.op === '(') { v = ternary(); if (!op(')')) throw new Error(')'); }
      else if (k.op === '-') return -num(primary()); else if (k.op === '+') return num(primary()); else if (k.op === '!') return !primary();
      else if (k.id) {
        let name = k.id;
        while (t[i] && t[i].op === '.' && t[i + 1] && t[i + 1].id && (name === 'Math')) { name += '.' + t[i + 1].id; i += 2; }
        if (t[i] && t[i].op === '(') {
          i++; const args = []; if (!op(')')) { do args.push(ternary()); while (op(',')); if (!op(')')) throw new Error(')'); }
          if (!FN[name]) throw new Error('fn ' + name); v = FN[name](args);
        } else if (name in vars) v = vars[name]; else if (name === 'true') v = true; else if (name === 'false') v = false; else if (name === 'null' || name === 'undefined') v = null;
        else throw new Error('name ' + name);
      } else throw new Error('tok');
      while (t[i] && t[i].op === '.' && t[i + 1] && t[i + 1].id && t[i + 2] && t[i + 2].op === '(') {
        const f = t[i + 1].id; i += 3; const args = []; if (!op(')')) { do args.push(ternary()); while (op(',')); if (!op(')')) throw new Error(')'); }
        if (f === 'toFixed') v = num(v).toFixed(num(args[0])); else if (f === 'toString') v = String(v); else if (f === 'toLocaleString') v = num(v).toLocaleString('en-US'); else throw new Error('method ' + f);
      }
      return v;
    }
    const mul = () => { let a = primary(); for (;;) { if (op('*')) a = num(a) * num(primary()); else if (op('/')) a = num(a) / num(primary()); else if (op('%')) a = num(a) % num(primary()); else return a; } };
    const add = () => { let a = mul(); for (;;) { if (op('+')) { const b = mul(); a = typeof a === 'string' || typeof b === 'string' ? String(a) + String(b) : a + b; } else if (op('-')) a = num(a) - num(mul()); else return a; } };
    const cmp = () => { let a = add(); for (;;) { if (op('<')) a = num(a) < num(add()); else if (op('>')) a = num(a) > num(add()); else if (op('<=')) a = num(a) <= num(add()); else if (op('>=')) a = num(a) >= num(add()); else if (op('===') || op('==')) a = a == add(); else if (op('!==') || op('!=')) a = a != add(); else return a; } };
    const and = () => { let a = cmp(); while (op('&&')) { const b = cmp(); a = a ? b : a; } return a; };
    const or = () => { let a = and(); while (op('||')) { const b = and(); a = a || b; } return a; };
    function ternary() { const c = or(); if (op('?')) { const a = ternary(); if (!op(':')) throw new Error(':'); const b = ternary(); return c ? a : b; } return c; }
    const out = ternary(); if (i < t.length) throw new Error('trailing'); return out;
  }

  const show = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : '') : v == null || v === false ? '' : String(v));
  const unq = (v) => v.replace(/^\{|\}$/g, '').trim();

  CV.hasDil = (s) => /\{@body\b|<card\b[\s\S]*?<\/card>/.test(String(s || '')) && /<(title|caption|label|slider|input|row|divider|stack|button|select)\b/.test(String(s || ''));

  /** Replace every widget program in `s` with plain text lines. Text outside the widget stays as it is. */
  CV.dilToText = function (s) {
    s = String(s);
    const vars = {};
    const run = (name, expr) => { try { vars[name] = evalExpr(expr, vars); } catch { /* value unknown */ } };
    // state and derived values
    s = s.replace(/^[ \t]*\{@body\s+const\s+\[\s*([\w$]+)\s*,\s*[\w$]+\s*\]\s*=\s*DIL\.useState\(([^\n]*)\)\s*\}[ \t]*\n?/gm, (_, n, init) => { run(n, init.trim()); return ''; });
    s = s.replace(/^[ \t]*\{@body\s+const\s+([\w$]+)\s*=\s*([^\n]*?)\s*\}[ \t]*\n?/gm, (_, n, e) => { run(n, e); return ''; });
    s = s.replace(/^[ \t]*\{@body\b[^\n]*\}[ \t]*\n?/gm, '');
    const fill = (txt) => txt.replace(/\{([^{}]*)\}/g, (_, e) => { try { return show(evalExpr(e, vars)); } catch { return ''; } });
    const text = (html) => fill(html.replace(/<[^>]+>/g, ' ')).replace(/[*_]{1,3}/g, '').replace(/\s+/g, ' ').trim();

    return s.replace(/<card\b[^>]*>([\s\S]*?)<\/card>/g, (_, inner) => {
      const lines = []; let titled = false;
      // rows: "Label ........ value" on one line
      inner = inner.replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, (__, r) => '\n' + r.split(/\n|(?=<label|<title|<caption)/).map(text).filter(Boolean).join(': ') + '\n');
      for (const raw of inner.split('\n')) {
        const line = raw.trim(); if (!line || /^<\/?(divider|stack|col|grid)\b[^>]*\/?>$/.test(line)) continue;
        const inp = /<input\b[^>]*\bvalue=\{([^}]*)\}/.exec(line);
        if (inp) { let v = ''; try { v = show(evalExpr(inp[1], vars)); } catch { /* unknown */ } if (v && lines.length) lines[lines.length - 1] += ': ' + v; continue; }
        if (/^<slider\b/.test(line) || /^<(button|select)\b/.test(line)) continue;
        // a list item or line holding a label and its value: "Estimated clips: 276"
        const parts = [...line.matchAll(/<(title|caption|label)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => ({ k: m[1], v: text(m[2]) })).filter((p) => p.v);
        if (parts.length > 1) { lines.push(parts.map((p) => p.v).join(': ')); continue; }
        if (parts.length === 1) { lines.push(parts[0].k === 'title' && !titled ? '**' + parts[0].v + '**' : parts[0].v); if (parts[0].k === 'title') titled = true; continue; }
        const plain = text(line.replace(/^[•*-]\s*/, '')); if (plain) lines.push(plain);
      }
      return '\n\n' + lines.join('\n\n') + '\n\n';
    }).replace(/\n{3,}/g, '\n\n');
  };
})();
