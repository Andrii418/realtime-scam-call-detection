from collections import deque
from collections.abc import Callable, Hashable
from enum import Enum, auto
from time import monotonic

HOUR = 3600


class Entry(Enum):
    NEW = auto()
    REPEATED = auto()
    REFUSED = auto()


class Gate:
    def __init__(self, each: int = 5, everyone: int = 100, clock: Callable[[], float] = monotonic):
        self._each, self._everyone, self._clock = each, everyone, clock
        self._past: deque[tuple[float, str, Hashable]] = deque()

    def look(self, sender: str, report: Hashable) -> Entry:
        while self._past and self._past[0][0] <= self._clock() - HOUR:
            self._past.popleft()
        mine = [earlier for _, known, earlier in self._past if known == sender]
        if report in mine:
            return Entry.REPEATED
        if len(mine) >= self._each or len(self._past) >= self._everyone:
            return Entry.REFUSED
        return Entry.NEW

    def remember(self, sender: str, report: Hashable) -> None:
        self._past.append((self._clock(), sender, report))
