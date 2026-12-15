#!/bin/zsh
# Explicit macOS launcher for the default task. Leave existing jobs alone.
cd "${0:A:h}" || exit 1
/usr/bin/open -a Terminal "$PWD/Qwen.command"
exec ./tools/qwen-runner/Start.command
