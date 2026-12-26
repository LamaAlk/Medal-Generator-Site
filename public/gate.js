// قفل دخول مؤقت لدفاتر لمى. يحفظ الجهاز بعد أول دخول. لإزالته: احذفي سطر gate.js من الصفحات الأربع
(() => {
  const S = 'f2dfe2e4d7fa8c5c4db3d3bf607fc2c7', H = '588685ac99165f27f5c92b5658958f5e3e6461316de49c9b78d67dbfaa4d0a76', K = 'lama-gate'; let ok = null; try { ok = localStorage.getItem(K); } catch {}
  if (ok === H) return;
  window.stop();
  const css = `*{box-sizing:border-box}html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#1f140e;color:#f7ead8;font:16px/1.7 system-ui,"Segoe UI",Tahoma,sans-serif;padding:20px}form{width:min(320px,100%);display:grid;gap:14px}h1{font-size:28px;margin:0 0 6px;font-weight:600}label{display:grid;gap:4px;font-size:14px;color:#d9c3a6}input{font:inherit;font-size:16px;color:#f7ead8;background:#36261b;border:0;border-radius:12px;padding:11px 14px;width:100%}input:focus-visible,button:focus-visible{outline:2px solid #ffb668;outline-offset:2px}button{font:inherit;font-weight:600;border:0;border-radius:12px;padding:11px;background:#f7ead8;color:#1f140e;cursor:pointer;margin-top:4px}button:disabled{opacity:.6}p{margin:0;min-height:1.7em;font-size:14px;color:#ffb668}`;
  const draw = () => {
    document.documentElement.innerHTML = `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دفاتر لمى</title><style>${css}</style></head><body><form><h1>دفاتر لمى</h1><label>الاسم<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>كلمة المرور<input name="password" type="password" autocomplete="current-password" required></label><button>دخول</button><p role="alert"></p></form></body>`;
    document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl';
    const f = document.querySelector('form'), p = f.querySelector('p'), b = f.querySelector('button'); f.username.focus();
    f.onsubmit = async e => { e.preventDefault(); b.disabled = true; p.textContent = '';
      const T = new TextEncoder(), k = await crypto.subtle.importKey('raw', T.encode(f.username.value.trim().toLowerCase() + '\n' + f.password.value), 'PBKDF2', false, ['deriveBits']), d = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: T.encode(S), iterations: 600000 }, k, 256), h = [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
      if (h !== H) { p.textContent = 'الاسم أو كلمة المرور غير صحيحة.'; b.disabled = false; f.password.select(); return; }
      try { localStorage.setItem(K, H); } catch { p.textContent = 'المتصفح يمنع الحفظ. اسمحي بحفظ بيانات الموقع وجربي مرة ثانية.'; b.disabled = false; return; }
      location.reload(); };
  };
  draw();
})();
