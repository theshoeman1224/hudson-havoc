"""Reads `simctl list devices available --json` and prints the id of an iPhone with the newest iOS."""

import json
import re
import sys


def newest_iphone(runtimes: dict[str, list[dict[str, str]]]) -> str:
    versions = []
    for runtime, devices in runtimes.items():
        match = re.search(r"\.iOS-(\d+)-(\d+)", runtime)
        phones = [device["udid"] for device in devices if device["name"].startswith("iPhone")]
        if match and phones:
            versions.append(((int(match[1]), int(match[2])), phones[0]))
    if not versions:
        raise SystemExit("There is no iPhone simulator")
    return max(versions)[1]


if __name__ == "__main__":
    print(newest_iphone(json.load(sys.stdin)["devices"]))
