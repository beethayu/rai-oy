"""Sync key rai-oy project files into a single snapshot on Google Drive."""

from datetime import datetime
import os
from pathlib import Path
import subprocess
import sys

REPO_ROOT = Path(__file__).resolve().parent.parent

TARGET_FILES = [
    "PROJECT.md",
    "roadmap.json",
    "gas/Chat.gs",
    "gas/Code.gs",
    "gas/Api.gs",
    "index.html",
    "css/style.css",
    "js/core.js",
    "js/plots-today.js",
    "js/vehicles.js",
    "js/bills-stock.js",
    "js/map-sat.js",
    "js/chat.js",
]

DRIVE_CANDIDATES = [
    Path(r"G:\My Drive"),
    Path("{USERPROFILE}") / "My Drive",
    Path("{USERPROFILE}") / "Google Drive" / "My Drive",
    Path("{USERPROFILE}") / "Google Drive",
]


def _run_git(args: list[str]) -> str:
    """Run a git command in REPO_ROOT and return stripped stdout, or 'unknown'."""
    try:
        res = subprocess.run(
            ["git", "-C", str(REPO_ROOT), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
        if res.returncode == 0:
            out = res.stdout.strip()
            if out:
                return out
    except OSError:
        pass
    return "unknown"


def _find_output_path() -> Path:
    """Locate Google Drive sync folder on Windows, or fallback to repo root."""
    user_profile = os.environ.get("USERPROFILE") or str(Path.home())
    for raw in DRIVE_CANDIDATES:
        candidate = Path(str(raw).replace("{USERPROFILE}", user_profile))
        if candidate.is_dir():
            sync_dir = candidate / "rai-oy-sync"
            sync_dir.mkdir(parents=True, exist_ok=True)
            return sync_dir / "rai-oy-latest.txt"
    return REPO_ROOT / "rai-oy-latest.txt"


def build_snapshot() -> str:
    """Build combined UTF-8 snapshot text with header and all available target files."""
    now_str = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S %z")
    commit_hash = _run_git(["rev-parse", "--short", "HEAD"])
    commit_subject = _run_git(["log", "-1", "--pretty=%s"])

    sep = "=" * 72
    parts = [
        "\n".join(
            [
                sep,
                "rai-oy latest code snapshot",
                f"Updated : {now_str}",
                f"Commit  : {commit_hash} - {commit_subject}",
                sep,
                "",
            ]
        )
    ]

    for rel_path in TARGET_FILES:
        file_path = REPO_ROOT / rel_path
        if not file_path.is_file():
            print(f"[WARN] File not found, skipping: {rel_path}", file=sys.stderr)
            continue
        content = file_path.read_text(encoding="utf-8", errors="replace")
        parts.append(f"{sep}\nFILE: {rel_path}\n{sep}\n{content.rstrip()}\n")

    return "\n".join(parts)


def build_diff_snapshot() -> str:
    """Build UTF-8 diff text for the latest commit (HEAD~1..HEAD)."""
    now_str = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S %z")
    commit_hash = _run_git(["rev-parse", "--short", "HEAD"])
    commit_subject = _run_git(["log", "-1", "--pretty=%s"])
    show_stat = _run_git(["show", "--stat", "HEAD"])
    diff_text = _run_git(["diff", "HEAD~1", "HEAD"])

    sep = "=" * 72
    return "\n".join(
        [
            sep,
            "rai-oy latest commit diff",
            f"Updated : {now_str}",
            f"Commit  : {commit_hash} - {commit_subject}",
            sep,
            "",
            f"{sep}\nGIT SHOW --STAT HEAD\n{sep}\n{show_stat}",
            "",
            f"{sep}\nGIT DIFF HEAD~1 HEAD\n{sep}\n{diff_text}",
            "",
        ]
    )


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    out_path = _find_output_path()
    snapshot = build_snapshot()
    out_path.write_text(snapshot, encoding="utf-8", errors="replace")
    size_kb = out_path.stat().st_size / 1024.0
    print(f"Saved: {out_path} ({size_kb:.1f} KB)")

    diff_path = out_path.parent / "rai-oy-diff.txt"
    diff_snapshot = build_diff_snapshot()
    diff_path.write_text(diff_snapshot, encoding="utf-8", errors="replace")
    diff_kb = diff_path.stat().st_size / 1024.0
    print(f"Saved: {diff_path} ({diff_kb:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
