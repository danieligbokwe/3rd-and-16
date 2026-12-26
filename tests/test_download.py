"""A download that breaks off never replaces a good file, and finished seasons are fetched once."""

import socket
import threading
from pathlib import Path

import pytest

from pipeline import download as downloads
from pipeline.config import FIRST_SNAPS_SEASON, FIRST_STATS_SEASON


def serve_once(body: bytes, promised: int) -> str:
    """A web address that answers one request, and says how long the answer should be."""
    server = socket.create_server(("127.0.0.1", 0))

    def answer() -> None:
        with server, server.accept()[0] as connection:
            connection.recv(4096)
            header = f"HTTP/1.1 200 OK\r\nContent-Length: {promised}\r\n\r\n"
            connection.sendall(header.encode() + body)

    threading.Thread(target=answer, daemon=True).start()
    return f"http://127.0.0.1:{server.getsockname()[1]}/file"


def test_a_whole_file_replaces_the_old_one(tmp_path: Path) -> None:
    path = tmp_path / "file"
    path.write_bytes(b"old")
    downloads.download(serve_once(b"new file", 8), path)
    assert path.read_bytes() == b"new file"


def test_half_a_file_does_not(tmp_path: Path) -> None:
    path = tmp_path / "file"
    path.write_bytes(b"old")
    with pytest.raises(OSError, match="Only 4 of 8 bytes arrived"):
        downloads.download(serve_once(b"new ", 8), path)
    assert path.read_bytes() == b"old"


def test_finished_seasons_are_downloaded_once(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fetched = []

    def fetch(url: str, path: Path) -> Path:
        fetched.append(url.rsplit("/", 1)[1])
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"")
        return path

    monkeypatch.setattr(downloads, "RAW_DIR", tmp_path)
    monkeypatch.setattr(downloads, "download", fetch)
    # Left over from while the 2030 season was being played, so it does not have every week
    (tmp_path / "snap_counts_2030.parquet").write_bytes(b"")

    past = downloads.download_past_seasons(2030)
    assert len(past.stats) == 2030 - FIRST_STATS_SEASON
    assert len(past.snaps) == 2030 - FIRST_SNAPS_SEASON
    assert not any("2030" in name for name in fetched)

    # A year later, only the season that has just ended is new
    fetched.clear()
    downloads.download_past_seasons(2031)
    assert fetched == ["stats_player_reg_2030.parquet", "snap_counts_2030.parquet"]
