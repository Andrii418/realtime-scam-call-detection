from collections.abc import Callable
from time import monotonic
from typing import Any

from psycopg_pool import ConnectionPool

DAYS = 30
KEPT = 600

TABLE = """
create table if not exists reports (
    id bigint generated always as identity primary key,
    day date not null default current_date,
    caller text not null,
    tricks text[] not null check (cardinality(tricks) > 0)
);
create index if not exists reports_by_day on reports (day);
"""

ADD = "insert into reports (caller, tricks) values (%s, %s)"

COUNT = """
with recent as (select caller, tricks from reports where day > current_date - %s::int)
select 'callers' as part, caller as id, count(*) as reports from recent group by caller
union all
select 'tricks', trick, count(*) from recent cross join unnest(tricks) as trick group by trick
order by reports desc, id
"""


class Reports:
    def __init__(self, address: str, clock: Callable[[], float] = monotonic):
        self._pool = ConnectionPool(
            address,
            min_size=0,
            max_size=4,
            timeout=20,
            open=False,
            check=ConnectionPool.check_connection,
            kwargs={"prepare_threshold": None},
        )
        self._clock = clock
        self._summary: dict[str, Any] | None = None
        self._counted = 0.0

    def open(self) -> None:
        self._pool.open()
        with self._pool.connection() as connection:
            connection.execute(TABLE)

    def close(self) -> None:
        self._pool.close()

    def add(self, caller: str, tricks: list[str]) -> None:
        with self._pool.connection() as connection:
            connection.execute(ADD, (caller, tricks))
        self._summary = None

    def summary(self) -> dict[str, Any]:
        if self._summary is None or self._clock() - self._counted > KEPT:
            self._summary, self._counted = self._count(), self._clock()
        return self._summary

    def _count(self) -> dict[str, Any]:
        with self._pool.connection() as connection:
            rows = connection.execute(COUNT, (DAYS,)).fetchall()
        parts: dict[str, list[dict[str, Any]]] = {"callers": [], "tricks": []}
        for part, name, reports in rows:
            parts[part].append({"id": name, "reports": reports})
        return {"days": DAYS, "reports": sum(row["reports"] for row in parts["callers"]), **parts}
