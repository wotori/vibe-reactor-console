#!/bin/zsh
# Attach to the local agent. Closing Plasma leaves the runner alone.
cd "${0:A:h}" || exit 1
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
exec cargo run --locked -p plasma-reactor -- --qwen "$@"
