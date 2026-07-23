"""Unit tests for the native GitHub Contents API publish module.

All GitHub API calls are mocked at the httpx.AsyncClient method level — no
real network calls, no real tokens.
"""
import httpx
import pytest

from app.core.config import get_settings
from app.features.notes import github_publish


@pytest.fixture(autouse=True)
def _configure_github(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "github_token", "fake-test-token")
    monkeypatch.setattr(settings, "github_pages_repo", "alsetyaardana/notes-alindra")
    monkeypatch.setattr(settings, "github_pages_branch", "main")


def _response(status_code: int, json_body: dict | None = None, text: str = "", url: str = "https://api.github.com/x", method: str = "GET"):
    request = httpx.Request(method, url)
    kwargs = {"request": request}
    if json_body is not None:
        kwargs["json"] = json_body
    elif text:
        kwargs["text"] = text
    return httpx.Response(status_code, **kwargs)


def test_publish_content_not_configured_raises_409(monkeypatch):
    from fastapi import HTTPException

    settings = get_settings()
    monkeypatch.setattr(settings, "github_token", "")

    with pytest.raises(HTTPException) as exc:
        import asyncio
        asyncio.run(github_publish.publish_content("my-slug", "Title", None, [], [], "body"))
    assert exc.value.status_code == 409


def test_publish_content_creates_when_file_absent(monkeypatch):
    import asyncio

    calls = []

    async def fake_get(self, url, **kwargs):
        calls.append(("GET", url))
        return _response(404, url=url)

    async def fake_put(self, url, **kwargs):
        calls.append(("PUT", url, kwargs.get("json")))
        return _response(201, json_body={"content": {"sha": "new-sha"}}, url=url, method="PUT")

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    monkeypatch.setattr(httpx.AsyncClient, "put", fake_put)

    result = asyncio.run(github_publish.publish_content("hello-world", "Hello World", None, ["Tech"], ["a", "b"], "Body text"))

    assert result["path"] == "content/posts/hello-world.md"
    assert "title: \"Hello World\"" in result["content"]
    assert "draft: false" in result["content"]
    put_call = next(c for c in calls if c[0] == "PUT")
    assert "sha" not in put_call[2]  # create path — no existing sha sent


def test_publish_content_updates_with_existing_sha(monkeypatch):
    import asyncio

    async def fake_get(self, url, **kwargs):
        return _response(200, json_body={"sha": "existing-sha-123"}, url=url)

    put_bodies = []

    async def fake_put(self, url, **kwargs):
        put_bodies.append(kwargs.get("json"))
        return _response(200, json_body={"content": {"sha": "updated-sha"}}, url=url, method="PUT")

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    monkeypatch.setattr(httpx.AsyncClient, "put", fake_put)

    asyncio.run(github_publish.publish_content("hello-world", "Hello World", None, [], [], "Body"))

    assert put_bodies[0]["sha"] == "existing-sha-123"


def test_unpublish_deletes_content_and_images(monkeypatch):
    import asyncio

    deleted_paths = []

    async def fake_get(self, url, **kwargs):
        return _response(200, json_body={"sha": "sha-1"}, url=url)

    async def fake_request(self, method, url, **kwargs):
        deleted_paths.append(url)
        return _response(200, json_body={}, url=url, method=method)

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    monkeypatch.setattr(httpx.AsyncClient, "request", fake_request)

    asyncio.run(github_publish.unpublish("hello-world", ["hello-world-1.png"], delete_images=True))

    assert any("content/posts/hello-world.md" in p for p in deleted_paths)
    assert any("static/images/posts/hello-world-1.png" in p for p in deleted_paths)


def test_unpublish_is_idempotent_when_file_already_absent(monkeypatch):
    import asyncio

    async def fake_get(self, url, **kwargs):
        return _response(404, url=url)

    delete_calls = []

    async def fake_request(self, method, url, **kwargs):
        delete_calls.append(url)
        return _response(200, url=url, method=method)

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    monkeypatch.setattr(httpx.AsyncClient, "request", fake_request)

    # Should not raise even though the file is already gone.
    asyncio.run(github_publish.unpublish("already-gone", [], delete_images=True))
    assert delete_calls == []


def test_publish_content_maps_401_to_502_without_leaking_body(monkeypatch):
    import asyncio

    async def fake_get(self, url, **kwargs):
        return _response(404, url=url)

    async def fake_put(self, url, **kwargs):
        response = _response(401, text="Bad credentials fake-test-token", url=url, method="PUT")
        raise httpx.HTTPStatusError("unauthorized", request=response.request, response=response)

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    monkeypatch.setattr(httpx.AsyncClient, "put", fake_put)

    with pytest.raises(httpx.HTTPStatusError):
        asyncio.run(github_publish.publish_content("hello-world", "Hello World", None, [], [], "Body"))
    # Router-level raise_publish_error() is what maps this to a safe 502;
    # verify it does so without leaking the upstream body or the token.
    try:
        asyncio.run(github_publish.publish_content("hello-world", "Hello World", None, [], [], "Body"))
    except httpx.HTTPStatusError as error:
        from fastapi import HTTPException
        with pytest.raises(HTTPException) as exc:
            github_publish.raise_publish_error(1, "publish", error)
        assert exc.value.status_code == 502
        assert "fake-test-token" not in exc.value.detail
        assert "Bad credentials" not in exc.value.detail


def test_publish_content_maps_network_error_to_502(monkeypatch):
    import asyncio
    from fastapi import HTTPException

    async def fake_get(self, url, **kwargs):
        raise httpx.ConnectError("connection refused")

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)

    with pytest.raises(httpx.ConnectError):
        asyncio.run(github_publish.publish_content("hello-world", "Hello World", None, [], [], "Body"))

    error = httpx.RequestError("connection refused")
    with pytest.raises(HTTPException) as exc:
        github_publish.raise_publish_error(1, "publish", error)
    assert exc.value.status_code == 502
