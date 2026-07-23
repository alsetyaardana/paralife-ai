"""Native GitHub Contents API publish pipeline for Notes -> Blog.

Replaces the former n8n webhook hand-off. The backend talks directly to the
GitHub REST API to commit/update/delete files in the target Hugo blog repo
(`alsetyaardana/notes-alindra`). The repo's own GitHub Actions workflow
(`.github/workflows/gh-pages.yml`) builds and deploys on every push to
`main`, so this module only needs to commit content — no separate
build/deploy trigger.

Security: never log or surface the GitHub token. Upstream error bodies are
not returned to the client (same spirit as the old `raise_webhook_error`).
"""
from __future__ import annotations

import base64
import logging
from datetime import date, datetime, time

import httpx
from fastapi import HTTPException

from ...core.config import get_settings
from ...models import Attachment

settings = get_settings()
logger = logging.getLogger(__name__)

GITHUB_API_BASE = "https://api.github.com"
BLOG_BASE_URL = "https://notes.alindra.my.id"
PUBLISH_SAFE_ERROR = "Publikasi gagal dikirim. Silakan coba lagi."


class GithubPublishNotConfigured(HTTPException):
    def __init__(self, detail: str = "GitHub publish belum dikonfigurasi") -> None:
        super().__init__(409, detail)


def _require_config() -> tuple[str, str, str]:
    token = settings.github_token
    repo = settings.github_pages_repo
    branch = settings.github_pages_branch
    if not token or not repo:
        raise GithubPublishNotConfigured()
    return token, repo, branch


def _headers(token: str) -> dict:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


def raise_publish_error(note_id: int, action: str, error: httpx.HTTPStatusError | httpx.RequestError) -> None:
    # Logs the failure category for operators without leaking the upstream
    # GitHub response body (which may echo back request details) or the
    # token to the client.
    if isinstance(error, httpx.HTTPStatusError):
        logger.warning(
            "github publish failure note_id=%s action=%s category=http_status status=%s",
            note_id, action, error.response.status_code,
        )
    else:
        logger.warning(
            "github publish failure note_id=%s action=%s category=request_error error_type=%s",
            note_id, action, type(error).__name__,
        )
    raise HTTPException(502, PUBLISH_SAFE_ERROR) from error


def _content_path(slug: str) -> str:
    return f"content/posts/{slug}.md"


def _image_path(filename: str) -> str:
    return f"static/images/posts/{filename}"


async def _get_file_sha(client: httpx.AsyncClient, headers: dict, repo: str, branch: str, path: str) -> str | None:
    response = await client.get(
        f"{GITHUB_API_BASE}/repos/{repo}/contents/{path}",
        headers=headers,
        params={"ref": branch},
    )
    if response.status_code == 404:
        return None
    response.raise_for_status()
    return response.json().get("sha")


async def _put_file(
    client: httpx.AsyncClient,
    headers: dict,
    repo: str,
    branch: str,
    path: str,
    content_bytes: bytes,
    message: str,
) -> None:
    sha = await _get_file_sha(client, headers, repo, branch, path)
    body = {
        "message": message,
        "content": base64.b64encode(content_bytes).decode("ascii"),
        "branch": branch,
    }
    if sha:
        body["sha"] = sha
    response = await client.put(
        f"{GITHUB_API_BASE}/repos/{repo}/contents/{path}",
        headers=headers,
        json=body,
    )
    response.raise_for_status()


def _yaml_string_list(values: list[str]) -> str:
    escaped = [f'"{value}"' for value in values]
    return "[" + ", ".join(escaped) + "]"


def _rfc3339(value: date | datetime | None) -> str:
    # Hugo frontmatter dates use RFC3339 with an explicit offset; note_date is
    # a plain date, so publish time is normalized to local midnight with the
    # configured timezone offset (Asia/Jakarta -> +07:00 by default).
    if isinstance(value, datetime):
        base = value
    elif isinstance(value, date):
        base = datetime.combine(value, time.min)
    else:
        base = datetime.now()
    return base.strftime("%Y-%m-%dT%H:%M:%S") + settings.blog_publish_utc_offset


def build_frontmatter(slug: str, title: str, note_date: date | datetime | None, categories: list[str], tags: list[str]) -> str:
    lines = [
        "---",
        f'title: "{title}"',
        f"date: {_rfc3339(note_date)}",
        "draft: false",
        f"categories: {_yaml_string_list(categories)}",
        f"tags: {_yaml_string_list(tags)}",
        f'slug: "{slug}"',
        "---",
        "",
    ]
    return "\n".join(lines)


async def publish_content(slug: str, title: str, note_date, categories: list[str], tags: list[str], markdown_body: str) -> dict:
    """Commit content/posts/{slug}.md via the GitHub Contents API (create or update)."""
    token, repo, branch = _require_config()
    frontmatter = build_frontmatter(slug, title, note_date, categories, tags)
    full_markdown = frontmatter + (markdown_body or "")
    path = _content_path(slug)
    async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
        await _put_file(
            client, _headers(token), repo, branch, path,
            full_markdown.encode("utf-8"),
            f"Publish {slug}",
        )
    return {"slug": slug, "path": path, "content": full_markdown}


async def publish_images(slug: str, images: list[Attachment], filename_fn) -> tuple[list[str], list[str]]:
    """Commit each image to static/images/posts/{filename}; return (hosted_urls, filenames)."""
    token, repo, branch = _require_config()
    uploaded_urls: list[str] = []
    filenames: list[str] = []
    from ...core.helpers import attachment_path

    async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
        headers = _headers(token)
        for index, image in enumerate(images, 1):
            filename = filename_fn(slug, index, image)
            filenames.append(filename)
            path = _image_path(filename)
            data = attachment_path(image).read_bytes()
            await _put_file(client, headers, repo, branch, path, data, f"Publish image {filename}")
            uploaded_urls.append(f"{BLOG_BASE_URL}/images/posts/{filename}")
    return uploaded_urls, filenames


async def _delete_file(client: httpx.AsyncClient, headers: dict, repo: str, branch: str, path: str, message: str) -> None:
    sha = await _get_file_sha(client, headers, repo, branch, path)
    if sha is None:
        return  # already absent — deletion is idempotent
    response = await client.request(
        "DELETE",
        f"{GITHUB_API_BASE}/repos/{repo}/contents/{path}",
        headers=headers,
        json={"message": message, "sha": sha, "branch": branch},
    )
    response.raise_for_status()


async def unpublish(slug: str, image_filenames: list[str], delete_images: bool = True) -> None:
    """Delete content/posts/{slug}.md (and optionally its images) via the Contents API."""
    token, repo, branch = _require_config()
    async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
        headers = _headers(token)
        await _delete_file(client, headers, repo, branch, _content_path(slug), f"Unpublish {slug}")
        if delete_images:
            for filename in image_filenames:
                await _delete_file(client, headers, repo, branch, _image_path(filename), f"Remove image {filename}")
