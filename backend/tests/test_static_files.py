"""The SPA route is reachable without a login, so it must not leave the static folder."""

import asyncio
from urllib.parse import unquote

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import mount_frontend

SECRET = "buiten-static"


@pytest.fixture
def site(tmp_path):
    static = tmp_path / "static"
    (static / "assets").mkdir(parents=True)
    (static / "index.html").write_text("index")
    (static / "sw.js").write_text("service worker")
    (tmp_path / "secret.txt").write_text(SECRET)
    # Shares the "static" prefix: a check on the path as plain text would let this through.
    (tmp_path / "static-oud").mkdir()
    (tmp_path / "static-oud" / "secret.txt").write_text(SECRET)

    app = FastAPI()
    mount_frontend(app, static)
    return TestClient(app), tmp_path


def raw_get(app: FastAPI, target: str) -> str:
    """Request `target` exactly as written, decoded the way uvicorn hands it to the app.

    The test client is httpx underneath, which collapses "//" and "../" before sending -
    a test through it would pass without the path ever reaching the route.
    """
    body = b""

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        nonlocal body
        body += message.get("body", b"")

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": unquote(target),
        "raw_path": target.encode(),
        "root_path": "",
        "query_string": b"",
        "headers": [(b"host", b"testserver")],
        "client": ("127.0.0.1", 1),
        "server": ("testserver", 80),
    }
    asyncio.run(app(scope, receive, send))
    return body.decode()


@pytest.mark.parametrize(
    "target",
    [
        "/{root}/secret.txt",  # //etc/passwd
        "/%2f{root_without_slash}/secret.txt",  # /%2fetc/passwd
        "/..%2fsecret.txt",
        "/../secret.txt",
        "/../static-oud/secret.txt",
    ],
)
def test_files_outside_the_static_folder_are_not_served(site, target):
    client, root = site
    target = target.format(root=root, root_without_slash=str(root).lstrip("/"))
    assert raw_get(client.app, target) == "index"


def test_static_files_and_client_side_routes_still_work(site):
    client, _ = site
    assert client.get("/sw.js").text == "service worker"
    assert client.get("/").text == "index"
    assert client.get("/transacties").text == "index"
    assert client.get("/%00").text == "index"
