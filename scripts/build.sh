#!/bin/sh
# Builds js/platelet.wasm. CI uses Blood 0.0.19, Clang 23 and wasm-ld; without wasm-ld on PATH, the
# linker that ships with Rust is used.
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
if [ -z "${BLOOD_WASM_LD:-}" ] && ! command -v wasm-ld >/dev/null; then
  host=$(rustc -vV | sed -n 's/^host: //p')
  BLOOD_WASM_LD="$(rustc --print sysroot)/lib/rustlib/$host/bin/gcc-ld/wasm-ld"
  export BLOOD_WASM_LD
fi
mkdir -p js
exec blood build platelet.c_new --emit cdylib --target wasm32-unknown-unknown --release --opt 3 -o "${1:-js/platelet.wasm}"
