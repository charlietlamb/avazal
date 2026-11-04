import os
import sys

from moto.moto_server.werkzeug_app import (
    DomainDispatcherApplication,
    create_backend_app,
)
from waitress import serve

port = int(sys.argv[1])
os.environ.setdefault("MOTO_PORT", str(port))
serve(
    DomainDispatcherApplication(create_backend_app),
    host="127.0.0.1",
    port=port,
    threads=16,
    ident="moto",
    _quiet=True,
)
