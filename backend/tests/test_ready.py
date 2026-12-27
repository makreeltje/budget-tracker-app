"""Liveness and readiness must give different answers when the database is gone."""

import socket
import time

import pytest
from fastapi.testclient import TestClient

from app import db as app_db
from app.main import app


@pytest.fixture
def silent_server():
    """Accepts a connection and then never says a word, like a database that hangs."""
    with socket.create_server(("127.0.0.1", 0)) as server:
        yield server.getsockname()[1]


def _point_at(monkeypatch, port: int) -> None:
    url = f"postgresql+psycopg://budget:budget@127.0.0.1:{port}/budget"
    monkeypatch.setattr(app_db, "readiness_engine", app_db.probe_engine(url))


def test_ready_when_the_database_answers(engine):
    assert TestClient(app).get("/api/ready").status_code == 200


def test_not_ready_but_alive_when_the_database_refuses(monkeypatch):
    with socket.create_server(("127.0.0.1", 0)) as server:
        port = server.getsockname()[1]
    _point_at(monkeypatch, port)
    client = TestClient(app)
    assert client.get("/api/ready").status_code == 503
    assert client.get("/api/health").status_code == 200


def test_a_hanging_database_does_not_hang_the_check(monkeypatch, silent_server):
    _point_at(monkeypatch, silent_server)
    started = time.monotonic()
    assert TestClient(app).get("/api/ready").status_code == 503
    assert time.monotonic() - started < 5
