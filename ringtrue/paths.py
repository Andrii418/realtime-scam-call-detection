from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHRASES = ROOT / "data" / "phrases"
CALLS = ROOT / "data" / "calls"
HEARD = ROOT / "data" / "heard.jsonl"
SPEECH_MODEL = ROOT / "models" / "speech" / "vosk-model-small-pl-0.22"
LANGUAGE_MODEL = ROOT / "models" / "language" / "mmlw-retrieval-e5-small"
VOICES = ROOT / "models" / "voices"
BUILD = ROOT / "build"
NETWORK = BUILD / "network.pt"
WEB_MODELS = ROOT / "web" / "public" / "models"
WEB_RULES = ROOT / "web" / "src" / "rules.json"
VOCABULARY = WEB_MODELS / "vocabulary.json"
VOCABULARY_ROWS = BUILD / "rows.json"
