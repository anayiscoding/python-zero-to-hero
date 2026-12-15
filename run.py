"""Launch script for Python Zero to Hero web application (local & cloud production)."""

from __future__ import annotations

import asyncio
import os
import socket
import uvicorn


async def main() -> None:
    port_env = os.environ.get("PORT")
    if port_env:
        # Cloud hosting mode (Render, Railway, Fly.io, Docker)
        config = uvicorn.Config("backend.app:app", host="0.0.0.0", port=int(port_env), log_level="info")
        await uvicorn.Server(config).serve()
        return

    config_v4 = uvicorn.Config("backend.app:app", host="127.0.0.1", port=8000, log_level="info")
    server_v4 = uvicorn.Server(config_v4)
    servers = [server_v4.serve()]

    # Also bind IPv6 ::1 on Windows so http://localhost:8000 responds instantly
    if socket.has_ipv6:
        try:
            sock = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
            sock.bind(("::1", 8000))
            sock.close()
            config_v6 = uvicorn.Config("backend.app:app", host="::1", port=8000, log_level="warning")
            server_v6 = uvicorn.Server(config_v6)
            servers.append(server_v6.serve())
        except OSError:
            pass

    await asyncio.gather(*servers)


if __name__ == "__main__":
    asyncio.run(main())
