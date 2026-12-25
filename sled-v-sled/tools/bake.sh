#!/bin/sh
cd "$(dirname "$0")"; echo vega led neo ron tolya baba pel yeti beast ushanka | tr ' ' '\n' | xargs -P 4 -I{} node bake.js {}
