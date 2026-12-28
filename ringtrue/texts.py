from ringtrue.verdict import CALM, CAUTION, HANG_UP

STATES = {
    CALM: {
        "word": "Spokojnie",
        "advice": "Na razie nic podejrzanego.",
        "ending": "Brzmi zwyczajnie.",
        "closing": "Nic w tej rozmowie nie przypominało oszustwa. Pewności to nie daje, dlatego kodów, haseł i numeru "
        "karty i tak nie podawaj przez telefon.",
    },
    CAUTION: {
        "word": "Uważaj",
        "advice": "Niczego nie podawaj, nie instaluj i nie przelewaj.",
        "ending": "Brzmi podejrzanie.",
        "closing": "Padły zdania, jakich używają oszuści. Zanim cokolwiek zrobisz, sprawdź, kto naprawdę dzwonił.",
    },
    HANG_UP: {
        "word": "Rozłącz się",
        "advice": "Tak rozmawiają oszuści. Odłóż słuchawkę i niczego nie rób.",
        "ending": "Brzmi fałszywie.",
        "closing": "Tak rozmawiają oszuści. Nie rób nic z tego, o co prosił rozmówca.",
    },
}

REASONS = {
    "impersonation": "Nazwa banku, policji albo głos „wnuczka” ma uśpić czujność. Przedstawić może się każdy, a numer "
    "na ekranie da się podrobić.",
    "fear": "Zła wiadomość na początku odbiera spokój. W strachu trudniej zadać proste pytanie.",
    "urgency": "Pośpiech ma sprawić, że nie zdążysz nikogo zapytać. Prawdziwy bank i prawdziwa policja poczekają.",
    "isolation": "Zakaz rozmowy z bliskimi chroni tylko oszusta. Jedno pytanie do rodziny zwykle kończy całą sprawę.",
    "secret": "Kod działa jak podpis. Bank nie prosi przez telefon o kody ani hasła.",
    "transfer": "Bank nie prosi o przelew na „bezpieczne konto”, a policja nie zbiera kaucji przez telefon.",
    "install": "Taki program pokazuje rozmówcy ekran i pozwala klikać za właściciela.",
    "profit": "Pewny i szybki zysk nie istnieje. Pierwsza mała wypłata ma zachęcić do dużej wpłaty.",
}
