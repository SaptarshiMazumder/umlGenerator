#!/usr/bin/env bash
ROOT=srcV2
npx tsx srcV2/app/index.ts --root "$ROOT/$1" --out "$(basename "$(realpath "$ROOT/$1")").mmd" --verbose "$2"
