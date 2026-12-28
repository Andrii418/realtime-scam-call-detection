import os

from server.api import create_app
from server.limits import Gate
from server.store import Reports

app = create_app(Reports(os.environ["DATABASE_URL"]), Gate())
