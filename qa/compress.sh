#!/usr/bin/env bash
# Convert screenshot PNGs under qa/screens to JPEG (quality 80) to keep the repository small.
set -e
cd "$(dirname "$0")/screens"
find . -name "*.png" -print0 | while IFS= read -r -d '' f; do
  sips -s format jpeg -s formatOptions 80 "$f" --out "${f%.png}.jpg" >/dev/null 2>&1 && rm "$f"
done
du -sh .
