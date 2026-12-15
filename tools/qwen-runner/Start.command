#!/bin/zsh
cd "${0:A:h}" || exit 1
if ! command -v node >/dev/null; then
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
    source "$HOME/.nvm/nvm.sh" --silent
  fi
fi
unset NODE_DEBUG DEBUG PWDEBUG NODE_OPTIONS NODE_USE_ENV_PROXY
if ! command -v node >/dev/null; then
  echo "Требуется Node.js 22 или новее."
  exit 1
fi
exec node run.mjs --start "$@"
