import json
import os
from collections import Counter
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import make_conninfo

from ringtrue.paths import WEB_RULES
from ringtrue.tricks import CALLERS, TRICKS
from server.api import create_app
from server.limits import HOUR, Entry, Gate
from server.store import DAYS, KEPT, Reports

SCAM = {"caller": "bank", "tricks": ["fear", "secret"]}


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


class Notebook:
    def __init__(self):
        self.kept = []
        self.away = False

    def open(self):
        pass

    def close(self):
        pass

    def add(self, caller, tricks):
        if self.away:
            raise psycopg.OperationalError
        self.kept.append((caller, tricks))

    def summary(self):
        callers = Counter(caller for caller, _ in self.kept)
        tricks = Counter(trick for _, tricks in self.kept for trick in tricks)
        parts = {"callers": callers, "tricks": tricks}
        counts = {name: [{"id": key, "reports": n} for key, n in part.most_common()] for name, part in parts.items()}
        return {"days": DAYS, "reports": len(self.kept), **counts}


@pytest.fixture
def notebook():
    return Notebook()


@pytest.fixture
def client(notebook):
    with TestClient(create_app(notebook, Gate(each=2, everyone=3))) as client:
        yield client


def send(client, report, address="10.0.0.1"):
    return client.post("/api/reports", json=report, headers={"x-forwarded-for": f"{address}, 10.9.9.9"})


def test_a_report_comes_back_in_the_summary(client, notebook):
    answer = send(client, SCAM)
    assert answer.status_code == 201
    assert answer.json()["callers"] == [{"id": "bank", "reports": 1}]
    assert notebook.kept == [("bank", ["fear", "secret"])]
    assert client.get("/api/reports/summary").json() == answer.json()


@pytest.mark.parametrize(
    "report",
    [
        {"caller": "bank", "tricks": []},
        {"caller": "nobody", "tricks": ["fear"]},
        {"caller": "bank", "tricks": ["magic"]},
        {"caller": "bank", "tricks": ["fear"], "text": "proszę podać kod"},
        {"tricks": ["fear"]},
    ],
)
def test_anything_else_is_refused(client, notebook, report):
    assert send(client, report).status_code == 422
    assert not notebook.kept


@pytest.mark.parametrize("body", [b" " * 4000, (b" " * 1000 for _ in range(4))], ids=["at once", "in parts"])
def test_a_large_body_is_refused(client, notebook, body):
    assert client.post("/api/reports", content=body).status_code == 413
    assert not notebook.kept


def test_the_same_report_sent_twice_counts_once(client, notebook):
    send(client, SCAM)
    assert send(client, {"caller": "bank", "tricks": ["secret", "fear", "fear"]}).status_code == 201
    assert len(notebook.kept) == 1


def test_one_sender_and_all_senders_have_a_limit(client, notebook):
    answers = [send(client, {"caller": caller, "tricks": ["fear"]}) for caller in ("bank", "police", "family")]
    assert [answer.status_code for answer in answers] == [201, 201, 429]
    assert send(client, SCAM, "10.0.0.2").status_code == 201
    assert send(client, SCAM, "10.0.0.3").status_code == 429
    assert len(notebook.kept) == 3


def test_a_report_can_be_repeated_when_the_database_was_away(client, notebook):
    notebook.away = True
    assert send(client, SCAM).status_code == 503
    notebook.away = False
    assert send(client, SCAM).status_code == 201
    assert len(notebook.kept) == 1


def test_the_limit_is_forgotten_after_an_hour():
    clock = Clock()
    gate = Gate(each=1, clock=clock)
    gate.remember("a", "first")
    assert gate.look("a", "second") is Entry.REFUSED
    clock.now = HOUR
    assert gate.look("a", "second") is Entry.NEW


def test_the_page_and_the_server_share_their_lists():
    rules = json.loads(WEB_RULES.read_text(encoding="utf-8"))
    assert [trick["id"] for trick in rules["tricks"]] == list(TRICKS)
    assert {caller["id"]: caller["name"] for caller in rules["callers"]} == CALLERS


@pytest.fixture
def address():
    server = os.environ.get("TEST_DATABASE_URL")
    if not server:
        pytest.skip("TEST_DATABASE_URL is not set")
    schema = f"test_{uuid4().hex}"
    with psycopg.connect(server, autocommit=True) as connection:
        connection.execute(f"create schema {schema}")
        yield make_conninfo(server, options=f"-csearch_path={schema}")
        connection.execute(f"drop schema {schema} cascade")


def test_postgres_counts_the_last_days(address):
    clock = Clock()
    reports = Reports(address, clock)
    reports.open()
    reports.open()
    assert reports.summary() == {"days": DAYS, "reports": 0, "callers": [], "tricks": []}
    reports.add("bank", ["fear", "secret"])
    reports.add("police", ["fear"])
    reports.add("bank", ["urgency"])
    counted = reports.summary()
    assert counted["reports"] == 3
    assert counted["callers"] == [{"id": "bank", "reports": 2}, {"id": "police", "reports": 1}]
    assert counted["tricks"][0] == {"id": "fear", "reports": 2}
    with psycopg.connect(address) as connection:
        connection.execute("update reports set day = current_date - %s where caller = 'bank'", (DAYS,))
    assert reports.summary() == counted
    clock.now = KEPT + 1
    assert reports.summary()["callers"] == [{"id": "police", "reports": 1}]
    reports.close()
