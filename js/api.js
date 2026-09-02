(() => {
  const FALLBACKS = ["", "http://localhost:8788"];
  let resolved = undefined;

  async function baseUrl() {
    if (resolved !== undefined) return resolved;
    const tried = [];
    if (typeof window.FINLENS_API === "string") tried.push(window.FINLENS_API.replace(/\/$/, ""));
    FALLBACKS.forEach((b) => {
      if (!tried.includes(b)) tried.push(b);
    });
    for (const base of tried) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 1200);
        const res = await fetch(`${base}/api/health`, { signal: ctrl.signal });
        clearTimeout(t);
        if (res.ok) {
          resolved = base;
          return resolved;
        }
      } catch {
        /* try next */
      }
    }
    resolved = null;
    return null;
  }

  async function request(path, options = {}) {
    const base = await baseUrl();
    if (base === null) return null;
    const res = await fetch(`${base}${path}`, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  window.FinLensApi = {
    ready: () => baseUrl().then((b) => b !== null),
    health: () => request("/api/health"),
    list: (limit = 12) => request(`/api/analyses?limit=${limit}`),
    get: (id) => request(`/api/analyses/${encodeURIComponent(id)}`),
    save: (company, mode) =>
      request("/api/analyses", {
        method: "POST",
        body: JSON.stringify({ company, mode })
      }),
    analyze: (company, mode) =>
      request("/api/analyze", {
        method: "POST",
        body: JSON.stringify({ company, mode })
      }),
    chat: (question, company, mode) =>
      request("/api/chat", {
        method: "POST",
        body: JSON.stringify({ question, company, mode })
      })
  };
})();
