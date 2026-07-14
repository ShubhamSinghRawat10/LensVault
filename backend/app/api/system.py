import socket

from fastapi import APIRouter

from app.config import settings


router = APIRouter(prefix="/api/system", tags=["system"])


def _discover_lan_ipv4_addresses():
    candidates = []
    seen = set()

    def add(ip_address):
        if ip_address and not ip_address.startswith("127.") and ip_address not in seen:
            seen.add(ip_address)
            candidates.append(ip_address)

    # This does not send traffic, but lets the OS pick the default outbound interface.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("10.255.255.255", 1))
            add(sock.getsockname()[0])
    except OSError:
        pass

    try:
        hostname = socket.gethostname()
        for _, _, _, _, sockaddr in socket.getaddrinfo(hostname, None, family=socket.AF_INET):
            add(sockaddr[0])
    except OSError:
        pass

    return candidates


@router.get("/network")
def get_network_info():
    lan_ips = _discover_lan_ipv4_addresses()

    return {
        "lan_ip": lan_ips[0] if lan_ips else None,
        "lan_ips": lan_ips,
        "public_app_url": settings.PUBLIC_APP_URL,
    }
