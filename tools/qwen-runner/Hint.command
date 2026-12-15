#!/bin/zsh
set -eu
base="${0:A:h}"
sampler="$base/../../devos/qwen.py"
[[ -f "$base/qwen.py" ]] && sampler="$base/qwen.py"
exec /usr/bin/python3 -I -B "$sampler" --hint "$@"
