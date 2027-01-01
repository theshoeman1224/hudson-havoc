"""Prints the id of an iPhone simulator for an iOS version.

Usage: `xcrun simctl list devices available --json | python3 tools/first-iphone.py 27.1`

Takes the newest iOS that is not newer than the given one, because a simulator from a later Xcode may never start.
"""

import json
import re
import sys


def iphone_for(runtimes: dict[str, list[dict[str, str]]], wanted: tuple[int, int]) -> str:
    fitting = []
    for runtime, devices in runtimes.items():
        match = re.search(r"\.iOS-(\d+)-(\d+)", runtime)
        # Plain models such as "iPhone 17"; a folding one has two displays, which confuses screenshots.
        phones = [device["udid"] for device in devices if re.match(r"iPhone \d", device["name"])]
        if match and phones:
            version = int(match[1]), int(match[2])
            if version <= wanted:
                fitting.append((version, phones[0]))
    if not fitting:
        raise SystemExit("There is no iPhone simulator for this iOS version")
    return max(fitting)[1]


if __name__ == "__main__":
    major, minor = sys.argv[1].split(".")[:2]
    print(iphone_for(json.load(sys.stdin)["devices"], (int(major), int(minor))))
