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
DATA_FILES = [
    ROOT_DIR / "src" / "data" / "dinosaurs.ts",
    ROOT_DIR / "src" / "data" / "dinosaursExtraA.ts",
    ROOT_DIR / "src" / "data" / "dinosaursExtraB.ts",
]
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
    "wrong_prefix": "Good try, mate! That one's",
    "wrong_suffix": "Have another close look!",
    "rank_up": "Ripper job, explorer! You just reached a brand new safari rank!",
}


class DinoEntry(TypedDict):
    id: str
    name: str
    phonetic: str
    clue: str
    fact: str


def parse_dinosaurs(paths: list[Path]) -> list[DinoEntry]:
    pattern = re.compile(
        r"id:\s*'([^']+)'\s*,\s*"
        r"name:\s*'([^']+)'\s*,\s*"
        r"phonetic:\s*'([^']+)'\s*,\s*"
        r"group:\s*'[^']+'\s*,\s*"
        r"clue:\s*'((?:[^'\\]|\\.)*)'\s*,\s*"
        r"fact:\s*'((?:[^'\\]|\\.)*)'\s*,",
        re.MULTILINE,
    )
    entries: list[DinoEntry] = []
    seen_ids: set[str] = set()
    for ts_path in paths:
        source = ts_path.read_text(encoding="utf-8")
        for m in pattern.findall(source):
            dino_id = m[0]
            if dino_id in seen_ids:
                raise RuntimeError(f"Duplicate dinosaur id: {dino_id}")
            seen_ids.add(dino_id)
            entries.append(
                {
                    "id": dino_id,
                    "name": m[1],
                    "phonetic": m[2],
                    "clue": m[3].replace("\\'", "'"),
                    "fact": m[4].replace("\\'", "'"),
                }
            )
    if len(entries) != 148:
        raise RuntimeError(
            f"Expected 148 dinosaur entries across data files, parsed {len(entries)}"
        )
    return entries


def build_fact_script(entry: DinoEntry, idx: int) -> str:
    opener = PRAISE_OPENERS[idx % len(PRAISE_OPENERS)]
    fact_spoken = re.sub(
        rf"\b{re.escape(entry['name'])}\b",
        entry["phonetic"],
        entry["fact"],
    )
    fact_spoken = fact_spoken.replace("T. rex", "tie ranno saurus")
    return f"{opener} That's {entry['phonetic']}! {fact_spoken}"


def build_clue_script(entry: DinoEntry) -> str:
    clue_spoken = re.sub(
        rf"\b{re.escape(entry['name'])}\b",
        entry["phonetic"],
        entry["clue"],
    )
    return f"Look closely, mate! {clue_spoken}"


async def synthesize_clip(
    sem: asyncio.Semaphore,
    text: str,
    dest: Path,
    force: bool,
    rate: str = RATE,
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
                    rate=rate,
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
    dinos = parse_dinosaurs(DATA_FILES)
    sem = asyncio.Semaphore(6)

    tasks: list[asyncio.Task[tuple[Path, bool]]] = []

    for idx, dino in enumerate(dinos):
        name_path = OUT_ROOT / "names" / f"{dino['id']}.mp3"
        fact_path = OUT_ROOT / "facts" / f"{dino['id']}.mp3"
        clue_path = OUT_ROOT / "clues" / f"{dino['id']}.mp3"
        name_rate = "-18%" if len(dino["phonetic"]) <= 5 else RATE
        tasks.append(
            asyncio.create_task(
                synthesize_clip(sem, dino["phonetic"], name_path, force, rate=name_rate)
            )
        )
        tasks.append(
            asyncio.create_task(
                synthesize_clip(sem, build_fact_script(dino, idx), fact_path, force)
            )
        )
        tasks.append(
            asyncio.create_task(
                synthesize_clip(sem, build_clue_script(dino), clue_path, force)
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
