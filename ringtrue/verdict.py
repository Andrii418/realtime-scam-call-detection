CALM, CAUTION, HANG_UP = "calm", "caution", "hang_up"

WEIGHTS = {
    "impersonation": 1,
    "urgency": 1,
    "fear": 2,
    "isolation": 2,
    "profit": 2,
    "transfer": 3,
    "install": 3,
    "secret": 4,
}
CAUTION_FROM = 2.5
HANG_UP_FROM = 4.1


def judge(chances: dict[str, float]) -> str:
    score = sum(WEIGHTS[trick] * chance**2 for trick, chance in chances.items())
    if score >= HANG_UP_FROM:
        return HANG_UP
    return CAUTION if score >= CAUTION_FROM else CALM
