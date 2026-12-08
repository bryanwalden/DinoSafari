#!/usr/bin/env python3
"""
Batch-generate pre-rendered Australian neural MP3 voice clips for Dino Safari
using Microsoft's en-AU-WilliamNeural voice via edge-tts.
"""

from __future__ import annotations

import argparse
import asyncio
import re
import sys
from pathlib import Path
from typing import TypedDict

import edge_tts

VOICE = "en-AU-WilliamNeural"
RATE = "+0%"
PITCH = "-2Hz"
MIN_VALID_BYTES = 2048

ROOT_DIR = Path(__file__).resolve().parent.parent
DINOSAURS_TS = ROOT_DIR / "src" / "data" / "dinosaurs.ts"
OUT_ROOT = ROOT_DIR / "public" / "audio" / "dino-safari"

PRAISE_OPENERS = [
    "Crikey, spot on!",
    "Ripper guess!",
    "Beauty, mate!",
    "You nailed it!",
]

UI_CLIPS: dict[str, str] = {
    "welcome": "G'day explorer! Keep your eyes peeled on the jungle trail!",
    "rustle": "Hold up! Something's moving in the bushes!",
    "retry_1": "Good try, mate! Have another close look!",
    "retry_2": "Not quite that one! Check out its head and tail!",
    "retry_3": "Close! Listen to the choices again and give it another crack!",
}


class DinoEntry(TypedDict):
    id: str
    name: str
    phonetic: str
    fact: str


def parse_dinosaurs(ts_path: Path) -> list[DinoEntry]:
    source = ts_path.read_text(encoding="utf-8")
    pattern = re.compile(
        r"id:\s*'([^']+)'\s*,\s*"
        r"name:\s*'([^']+)'\s*,\s*"
        r"phonetic:\s*'([^']+)'\s*,\s*"
        r"group:\s*'[^']+'\s*,\s*"
        r"clue:\s*'[^']*'\s*,\s*"
        r"fact:\s*'([^']+)'\s*,",
        re.MULTILINE,
    )
    matches = pattern.findall(source)
    entries: list[DinoEntry] = [
        {"id": m[0], "name": m[1], "phonetic": m[2], "fact": m[3]}
        for m in matches
    ]
    if len(entries) != 48:
        raise RuntimeError(
            f"Expected 48 dinosaur entries in {ts_path}, parsed {len(entries)}"
        )
    return entries


def build_fact_script(entry: DinoEntry, idx: int) -> str:
    opener = PRAISE_OPENERS[idx % len(PRAISE_OPENERS)]
    # Replace the exact dinosaur name inside the fun fact with its smooth phonetic form
    fact_spoken = re.sub(
        rf"\b{re.escape(entry['name'])}\b",
        entry["phonetic"],
        entry["fact"],
    )
    # Also ensure "T. rex" reads cleanly
    fact_spoken = fact_spoken.replace("T. rex", "tie ranno saurus")
    return f"{opener} That's {entry['phonetic']}! {fact_spoken}"


async def synthesize_clip(
    sem: asyncio.Semaphore,
    text: str,
    dest: Path,
    force: bool,
) -> tuple[Path, bool]:
    if not force and dest.exists() and dest.stat().st_size > MIN_VALID_BYTES:
        return dest, False

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp_dest = dest.with_suffix(".tmp.mp3")

    last_err: Exception | None = None
    async with sem:
        for attempt in range(1, 5):
            try:
                communicate = edge_tts.Communicate(
                    text=text,
                    voice=VOICE,
                    rate=RATE,
                    pitch=PITCH,
                )
                await communicate.save(str(tmp_dest))
                if tmp_dest.exists() and tmp_dest.stat().st_size > MIN_VALID_BYTES:
                    tmp_dest.replace(dest)
                    return dest, True
                raise RuntimeError(
                    f"Generated file too small ({tmp_dest.stat().st_size if tmp_dest.exists() else 0} bytes)"
                )
            except Exception as exc:  # noqa: BLE001
                last_err = exc
                if tmp_dest.exists():
                    tmp_dest.unlink(missing_ok=True)
                await asyncio.sleep(0.8 * attempt)

    raise RuntimeError(f"Failed generating {dest}: {last_err}")


async def main_async(force: bool) -> None:
    dinos = parse_dinosaurs(DINOSAURS_TS)
    sem = asyncio.Semaphore(4)

    tasks: list[asyncio.Task[tuple[Path, bool]]] = []

    for idx, dino in enumerate(dinos):
        name_path = OUT_ROOT / "names" / f"{dino['id']}.mp3"
        fact_path = OUT_ROOT / "facts" / f"{dino['id']}.mp3"
        tasks.append(
            asyncio.create_task(
                synthesize_clip(sem, dino["phonetic"], name_path, force)
            )
        )
        tasks.append(
            asyncio.create_task(
                synthesize_clip(sem, build_fact_script(dino, idx), fact_path, force)
            )
        )

    for clip_id, line in UI_CLIPS.items():
        ui_path = OUT_ROOT / "ui" / f"{clip_id}.mp3"
        tasks.append(asyncio.create_task(synthesize_clip(sem, line, ui_path, force)))

    results = await asyncio.gather(*tasks)
    generated_count = sum(1 for _, created in results if created)
    skipped_count = len(results) - generated_count

    # Final integrity verification
    for path, _ in results:
        size = path.stat().st_size if path.exists() else 0
        if size <= MIN_VALID_BYTES:
            raise RuntimeError(f"Invalid clip {path}: {size} bytes")

    print(
        f"Dino Safari audio ready ({len(results)} total clips: "
        f"{generated_count} generated, {skipped_count} cached, voice={VOICE})."
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Dino Safari MP3 clips")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Regenerate all clips even if valid files already exist",
    )
    args = parser.parse_args()
    asyncio.run(main_async(force=args.force))
    return 0


if __name__ == "__main__":
    sys.exit(main())
