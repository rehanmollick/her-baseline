"""Pseudonymization at ingestion.

Real Sensor Bio user ids exist in exactly one place: data/private/pseudonyms.json (gitignored).
Everything written to the cache, to artifacts and to the UI uses the pseudonym ("R-07").
Names, emails, birthdays and body measurements are dropped before anything touches disk.
"""
from __future__ import annotations

import json
from typing import Any

from .. import config

DROP_KEYS = {
    "name", "first_name", "last_name", "full_name", "email", "birthday", "phone_number", "phone",
    "city_country", "height", "weight", "gender", "survey_id", "mac_address", "serial_number",
    "device_serial_number", "profile_picture", "avatar",
}


class Pseudonyms:
    def __init__(self) -> None:
        self.path = config.PRIVATE_DIR / "pseudonyms.json"
        self.map: dict[str, str] = json.loads(self.path.read_text()) if self.path.exists() else {}
        wearer = config.wearer_user_id()
        if wearer and wearer not in self.map:
            self.map[wearer] = config.WEARER_PSEUDONYM
            self._save()

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self.map, indent=1))

    def assign(self, user_ids: list[str]) -> None:
        """Give every new id the next free R-number. Existing assignments never change."""
        used = {int(p.split("-")[1]) for p in self.map.values()}
        n = 2
        changed = False
        for uid in user_ids:
            if uid in self.map:
                continue
            while n in used:
                n += 1
            self.map[uid] = f"R-{n:02d}"
            used.add(n)
            changed = True
        if changed:
            self._save()

    def pseudonym(self, user_id: str) -> str:
        return self.map[user_id]

    def user_id(self, pseudonym: str) -> str:
        for k, v in self.map.items():
            if v == pseudonym:
                return k
        raise KeyError(pseudonym)

    def scrub(self, obj: Any) -> Any:
        """Drop identifying fields and replace any known user id with its pseudonym."""
        if isinstance(obj, dict):
            return {k: self.scrub(v) for k, v in obj.items() if k.lower() not in DROP_KEYS}
        if isinstance(obj, list):
            return [self.scrub(v) for v in obj]
        if isinstance(obj, str):
            if obj in self.map:
                return self.map[obj]
            if "@" in obj:
                return "[removed]"
            for uid, p in self.map.items():
                if uid in obj:
                    obj = obj.replace(uid, p)
        return obj
