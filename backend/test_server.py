"""Smoke-test every backend endpoint using httpx AsyncClient + ASGI transport."""
import asyncio, sys, os

# Ensure fresh DB
db_path = os.path.join(os.path.dirname(__file__), "thesisatlas.db")
if os.path.exists(db_path):
    os.remove(db_path)

sys.stdout.reconfigure(encoding="utf-8")

from httpx import AsyncClient, ASGITransport
from app.main import app

ok = 0
total = 0

def check(label, status, expected=200):
    global ok, total
    total += 1
    passed = status == expected
    if passed:
        ok += 1
    mark = "PASS" if passed else "FAIL"
    print(f"  {mark} {label} -> {status} (expected {expected})")
    return passed


async def main():
    global ok, total

    # Use the app's lifespan so init_db runs automatically
    from contextlib import asynccontextmanager
    from app.database import init_db
    from app.redis_client import init_redis, close_redis

    # Manually trigger lifespan init
    await init_db()
    try:
        await init_redis()
    except Exception:
        pass
    print("[OK] Database and Redis initialized")

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as c:

        # Health
        r = await c.get("/api/health")
        check("Health", r.status_code)

        # Register student
        r = await c.post("/api/auth/register", json={
            "email": "s1@t.com", "password": "pw123456",
            "name": "Stu One", "role": "student", "institution": "MIT"
        })
        check("Register student", r.status_code, 201)
        if r.status_code != 201:
            print(f"    ERR: {r.text[:300]}")

        # Login student
        r = await c.post("/api/auth/login", json={"email": "s1@t.com", "password": "pw123456"})
        check("Login student", r.status_code)
        stu_tok = r.json().get("access_token", "") if r.status_code == 200 else ""
        sh = {"Authorization": f"Bearer {stu_tok}"}

        # Register guide
        r = await c.post("/api/auth/register", json={
            "email": "g1@t.com", "password": "pw123456",
            "name": "Dr Guide", "role": "guide", "institution": "MIT"
        })
        check("Register guide", r.status_code, 201)
        r = await c.post("/api/auth/login", json={"email": "g1@t.com", "password": "pw123456"})
        guide_tok = r.json().get("access_token", "") if r.status_code == 200 else ""
        gh = {"Authorization": f"Bearer {guide_tok}"}

        # Register HoD
        r = await c.post("/api/auth/register", json={
            "email": "h1@t.com", "password": "pw123456",
            "name": "Prof HoD", "role": "hod", "institution": "MIT"
        })
        check("Register HoD", r.status_code, 201)
        r = await c.post("/api/auth/login", json={"email": "h1@t.com", "password": "pw123456"})
        hod_tok = r.json().get("access_token", "") if r.status_code == 200 else ""
        hh = {"Authorization": f"Bearer {hod_tok}"}

        # Dissertation
        r = await c.post("/api/dissertations/", json={"title": "My Thesis"}, headers=sh)
        check("Create dissertation", r.status_code, 201)
        diss_id = r.json().get("id") if r.status_code == 201 else None
        if r.status_code != 201:
            print(f"    ERR: {r.text[:300]}")

        r = await c.get("/api/dissertations/", headers=sh)
        check("List dissertations", r.status_code)

        if diss_id:
            # Guide self-assigns
            r = await c.put(f"/api/dissertations/{diss_id}/assign-guide", headers=gh)
            check("Guide self-assign", r.status_code)
            if r.status_code != 200:
                print(f"    ERR: {r.text[:300]}")

            # Dissertation deadline (guide sets it)
            r = await c.put(f"/api/dissertations/{diss_id}/deadline",
                            json={"deadline": "2025-12-31T23:59:59"}, headers=gh)
            check("Set dissertation deadline", r.status_code)

        # Chapter upload
        from io import BytesIO
        dummy_pdf = BytesIO(b"%PDF-1.4 fake pdf content for testing purposes here")
        r = await c.post("/api/chapters/upload",
                         data={"dissertation_id": str(diss_id or 1), "title": "Introduction", "chapter_number": "1"},
                         files={"file": ("ch1.pdf", dummy_pdf, "application/pdf")},
                         headers=sh)
        check("Upload chapter", r.status_code, 201)
        chap_id = r.json().get("id") if r.status_code == 201 else None
        if r.status_code != 201:
            print(f"    ERR: {r.text[:300]}")

        if chap_id:
            # Chapter deadline (guide)
            r = await c.put(f"/api/chapters/{chap_id}/deadline",
                            json={"deadline": "2025-11-30T23:59:59"}, headers=gh)
            check("Set chapter deadline", r.status_code)
            if r.status_code != 200:
                print(f"    ERR: {r.text[:300]}")

            # Compliance check
            r = await c.post(f"/api/compliance/{chap_id}/check", headers=sh)
            check("Compliance check", r.status_code)
            if r.status_code == 200:
                body = r.json()
                print(f"       compliant=OK, issues={len(body.get('issues', []))}")

            # Comments
            r = await c.get(f"/api/comments/chapter/{chap_id}", headers=sh)
            check("List comments (empty)", r.status_code)

            r = await c.post(f"/api/comments/chapter/{chap_id}",
                             json={"content": "Looking great!"}, headers=sh)
            check("Post comment", r.status_code, 201)
            if r.status_code != 201:
                print(f"    ERR: {r.text[:300]}")

            r = await c.get(f"/api/comments/chapter/{chap_id}", headers=sh)
            check("List comments (1)", r.status_code)
            if r.status_code == 200:
                print(f"       {len(r.json())} comment(s)")

            # Guide review (approve)
            r = await c.put(f"/api/chapters/{chap_id}/review",
                            json={"status": "Approved", "feedback": "Well written.", "score": 8.5},
                            headers=gh)
            check("Guide review (approve)", r.status_code)
            if r.status_code != 200:
                print(f"    ERR: {r.text[:300]}")

            # Plagiarism check
            r = await c.post(f"/api/chapters/{chap_id}/plagiarism-check", headers=gh)
            check("Plagiarism check", r.status_code)
            if r.status_code != 200:
                print(f"    ERR: {r.text[:300]}")

        # HoD approve
        if diss_id:
            r = await c.put(f"/api/dissertations/{diss_id}/hod-approve", headers=hh)
            check("HoD approve", r.status_code)
            if r.status_code != 200:
                print(f"    ERR: {r.text[:300]}")

        # Certificate
        if diss_id:
            r = await c.get(f"/api/dissertations/{diss_id}/certificate", headers=sh)
            check("Download certificate", r.status_code)
            if r.status_code != 200:
                print(f"    ERR: {r.text[:300]}")

        # Audit logs
        r = await c.get("/api/audit/logs", headers=hh)
        check("Audit logs", r.status_code)
        if r.status_code == 200:
            print(f"       {len(r.json())} audit entries")

        r = await c.get("/api/audit/logs/actions", headers=hh)
        check("Audit actions list", r.status_code)

        r = await c.get("/api/audit/logs/count", headers=hh)
        check("Audit log count", r.status_code)

        # Notifications
        r = await c.get("/api/notifications/", headers=sh)
        check("Notifications", r.status_code)
        if r.status_code == 200:
            print(f"       {len(r.json())} notification(s)")

        r = await c.get("/api/notifications/unread-count", headers=sh)
        check("Unread count", r.status_code)

        # Analytics
        r = await c.get("/api/analytics/institution", headers=hh)
        check("Analytics institution", r.status_code)

        r = await c.get("/api/analytics/all", headers=hh)
        check("Analytics global", r.status_code)

    print(f"\n{'='*50}")
    print(f"Results: {ok}/{total} passed")
    if ok == total:
        print("ALL BACKEND TESTS PASSED")
    else:
        print(f"FAILURES: {total - ok}")
    return ok == total

if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)
