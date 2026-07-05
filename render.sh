#!/usr/bin/env bash
ROOT=C:/Users/sapma/OneDrive/Desktop/Projects/PC_Rent/pc-torrent
mkdir -p umls
npx tsx srcV2/app/index.ts --root "$ROOT/$1" --out "umls/$(basename "$(realpath "$ROOT/$1")").mmd" --verbose "$2"
