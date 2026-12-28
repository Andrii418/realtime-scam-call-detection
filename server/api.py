from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from enum import StrEnum
from hashlib import blake2b
from secrets import token_bytes
from threading import Lock
from typing import Annotated, Any

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from psycopg import OperationalError
from pydantic import BaseModel, ConfigDict, Field
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from ringtrue.tricks import CALLERS, TRICKS
from server.limits import Entry, Gate
from server.store import Reports

LARGEST = 2048
SALT = token_bytes(32)

Caller = StrEnum("Caller", {caller: caller for caller in CALLERS})
Trick = StrEnum("Trick", {trick: trick for trick in TRICKS})


class Report(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    caller: Caller
    tricks: Annotated[frozenset[Trick], Field(min_length=1)]


class Count(BaseModel):
    id: str
    reports: int


class Summary(BaseModel):
    days: int
    reports: int
    callers: list[Count]
    tricks: list[Count]


class SmallBodies:
    def __init__(self, app: ASGIApp):
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        taken = 0

        async def counted() -> Message:
            nonlocal taken
            message = await receive()
            taken += len(message.get("body", b""))
            if taken > LARGEST:
                raise HTTPException(413, "The report is too large")
            return message

        await self._app(scope, counted, send)


def sender_of(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    address = forwarded or (request.client.host if request.client else "")
    return blake2b(address.encode(), key=SALT, digest_size=16).hexdigest()


def create_app(reports: Reports, gate: Gate) -> FastAPI:
    lock = Lock()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        reports.open()
        yield
        reports.close()

    app = FastAPI(
        title="Ringtrue reports",
        description="Counts who phone scammers pretend to be and which tricks they use. A report holds nothing else.",
        lifespan=lifespan,
    )

    app.add_middleware(SmallBodies)

    @app.exception_handler(OperationalError)
    async def database_away(_: Request, __: OperationalError) -> JSONResponse:
        return JSONResponse({"detail": "The database does not answer"}, status_code=503)

    @app.get("/", include_in_schema=False)
    def home() -> RedirectResponse:
        return RedirectResponse("/docs")

    @app.get("/api/health")
    def health(response: Response) -> dict[str, str]:
        response.headers["Cache-Control"] = "no-store"
        return {"status": "ok"}

    @app.get("/api/reports/summary", response_model=Summary)
    def summary(response: Response) -> dict[str, Any]:
        response.headers["Cache-Control"] = "no-cache"
        response.headers["Vercel-CDN-Cache-Control"] = "max-age=60, stale-while-revalidate=604800"
        return reports.summary()

    @app.post("/api/reports", status_code=201, response_model=Summary)
    def add(report: Report, request: Request) -> dict[str, Any]:
        sender = sender_of(request)
        with lock:
            entry = gate.look(sender, report)
            if entry is Entry.REFUSED:
                raise HTTPException(429, "Too many reports, try again in an hour")
            if entry is Entry.NEW:
                reports.add(report.caller.value, sorted(trick.value for trick in report.tricks))
                gate.remember(sender, report)
        return reports.summary()

    return app
