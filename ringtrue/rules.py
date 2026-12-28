import json
import re
from typing import Any

from ringtrue.listener import AT_ONCE, CARRIED, MARKED_FROM, REMEMBERED
from ringtrue.paths import WEB_RULES
from ringtrue.texts import REASONS, STATES
from ringtrue.tricks import CALLERS, NAMES, TRICKS
from ringtrue.verdict import CAUTION_FROM, HANG_UP_FROM, WEIGHTS


def unbroken(text: str) -> str:
    return re.sub(r"\b([aiouwz]) ", "\\1\N{NO-BREAK SPACE}", text, flags=re.IGNORECASE)


def rules() -> dict[str, Any]:
    return {
        "tricks": [
            {"id": trick, "name": NAMES[trick], "weight": WEIGHTS[trick], "reason": unbroken(REASONS[trick])}
            for trick in TRICKS
        ],
        "callers": [{"id": caller, "name": name} for caller, name in CALLERS.items()],
        "listener": {"carried": CARRIED, "remembered": REMEMBERED, "atOnce": AT_ONCE, "markedFrom": MARKED_FROM},
        "verdict": {"caution": CAUTION_FROM, "hangUp": HANG_UP_FROM},
        "states": {state: {part: unbroken(text) for part, text in texts.items()} for state, texts in STATES.items()},
    }


def main() -> None:
    WEB_RULES.write_text(json.dumps(rules(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
