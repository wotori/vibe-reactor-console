#!/bin/zsh
# Attach only. The runner and the viewer have separate lifetimes.
cd "${0:A:h}" || exit 1
exec python3 dev_console.py --no-config --bundled --fps 24 --qwen "$@"
