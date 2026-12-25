#!/bin/sh
# Пересобрать модели: каждая деталь в своём процессе
cd "$(dirname "$0")"; for p in heroBody heroHead hat monBody monHead monJaw; do node bake.js $p & done; wait; node bake.js join
