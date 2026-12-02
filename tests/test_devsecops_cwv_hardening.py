import http.client
import json
import pathlib
import re
import sys
import threading

import pytest

VERB_DIR = pathlib.Path(__file__).resolve().parent.parent
if str(VERB_DIR) not in sys.path:
    sys.path.insert(0, str(VERB_DIR))

import devsecops_audit
import site_security
import verb_security_audit
import verb_server


def _http_req(port: int, method: str, path: str, body=None, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    hdrs = dict(headers or {})
    hdrs.setdefault("Host", f"127.0.0.1:{port}")
    raw = None
    if body is not None:
        raw = json.dumps(body).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
        hdrs["Content-Length"] = str(len(raw))
    conn.request(method, path, body=raw, headers=hdrs)
    resp = conn.getresponse()
    data = resp.read()
    resp_hdrs = {k.lower(): v for k, v in resp.getheaders()}
    conn.close()
    return resp.status, resp_hdrs, data


@pytest.fixture()
def isolated_verb_server(tmp_path, monkeypatch):
    monkeypatch.setenv("VERB_DB_PATH", str(tmp_path / "hardening.db"))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)
    db, redis_store = verb_server.create_app_runtime(str(VERB_DIR), env="development")
    verb_server.configure_runtime(db, redis_store)
    srv = verb_server.VerbThreadingServer(("127.0.0.1", 0), verb_server.VerbProductionHandler)
    port = srv.server_address[1]
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    try:
        yield port, db, redis_store
    finally:
        srv.shutdown()
        srv.server_close()
        db.close()


def test_strict_csp_zero_inline_js_and_edge_headers():
    for cfg in ("vercel.json", "_headers"):
        txt = (VERB_DIR / cfg).read_text(encoding="utf-8")
        for m in re.finditer(r"script-src\s+([^;\"]+)", txt, re.I):
            assert "'unsafe-inline'" not in m.group(1), f"{cfg} still allows unsafe-inline in script-src"

    audit = devsecops_audit.audit_csp_xss_and_secrets()
    assert audit["inlineScriptHtmlFiles"] == []
    assert audit["unsafeInlineScriptSrcFiles"] == []
    assert audit["secretHits"] == []


def test_encrypted_cookie_open_redirect_ssrf_and_fail_closed_500(isolated_verb_server, monkeypatch):
    port, _, _ = isolated_verb_server

    sealed = site_security.seal_cookie_value("verb-secret-key", "verb-cookie-enc-v1", "sess_tok_xyz")
    assert sealed.startswith("enc1:")
    assert site_security.unseal_cookie_value("verb-secret-key", "verb-cookie-enc-v1", sealed, 60) == "sess_tok_xyz"
    assert site_security.unseal_cookie_value("verb-secret-key", "verb-cookie-enc-v1", sealed + "!", 60) == ""

    for bad in ("https://evil.example/login", "//evil.example", "javascript:alert(1)", "/\\evil.example", "https://verbandco.com@evil.example"):
        assert site_security.sanitize_return_path(bad, "/account.html") == "/account.html"
    assert site_security.sanitize_return_path("/product.html?handle=backpack", "/account.html") == "/product.html?handle=backpack"

    acc_js = (VERB_DIR / "scripts" / "account_1.js").read_text(encoding="utf-8")
    assert "parsedRet.origin === window.location.origin" in acc_js

    for bad_ssrf in ("http://evil.com", "https://169.254.169.254/latest/meta-data/", "https://127.0.0.1/api", "https://10.0.0.1/"):
        with pytest.raises(ValueError):
            verb_security_audit.validate_outbound_https_url(bad_ssrf, resolve_dns=False)

    monkeypatch.setenv("VERB_GOOGLE_CLIENT_ID", "test-verb-client.apps.googleusercontent.com")
    monkeypatch.setenv("VERB_GOOGLE_CLIENT_SECRET", "test-verb-secret")
    s, hdrs, _ = _http_req(port, "GET", "/api/auth/google?next=//evil.example")
    assert s == 302
    assert hdrs.get("location", "").startswith("https://accounts.google.com/")
    assert "verb_g_state=enc1:" in hdrs.get("set-cookie", "")
    assert "Python" not in hdrs.get("server", "")

    def _boom(*_args, **_kwargs):
        raise RuntimeError("psycopg.OperationalError: postgresql://internal_secret_host/verb_db")

    monkeypatch.setattr(verb_server.VerbProductionHandler, "_handle_api_get", _boom)
    s500, _, raw500 = _http_req(port, "GET", "/api/health")
    assert s500 == 500
    assert json.loads(raw500.decode("utf-8")) == {"ok": False, "error": "Internal server error."}
    assert b"postgresql://" not in raw500 and b"Traceback" not in raw500


def test_cwv_webp_debounce_lazy_videos_and_devsecops_workflow():
    search_js = (VERB_DIR / "verb_search.js").read_text(encoding="utf-8")
    assert "clearTimeout(inputTimer)" in search_js
    assert "setTimeout(" in search_js

    pdp_js = (VERB_DIR / "verb_product_page.js").read_text(encoding="utf-8")
    assert "fetchpriority" in pdp_js
    assert "-640w.webp" in pdp_js

    home_html = (VERB_DIR / "verbandco.html").read_text(encoding="utf-8")
    assert 'preload="metadata"' not in home_html
    assert 'fetchpriority="high"' in home_html

    cwv = devsecops_audit.audit_cwv_hygiene()
    assert cwv["webpAssetsCount"] >= 100
    assert cwv["pagesWithFetchpriorityHigh"] >= 10
    assert cwv["htmlImgsWithSrcset"] >= 200

    wf = (VERB_DIR / ".github/workflows/security-daily-ops.yml").read_text(encoding="utf-8")
    assert "15 3,15 * * *" in wf
    assert "gitleaks" in wf
    assert "bandit" in wf
    assert "devsecops_audit.py" in wf
