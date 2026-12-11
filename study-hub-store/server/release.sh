#!/usr/bin/env bash
# Ace Lab release: test -> backup -> additive migrations -> content -> build -> deploy -> survival check.
# Run from study-hub-store/server. User data lives only in D1 and is never rebuilt by a release.
set -euo pipefail
cd "$(dirname "$0")"
TS=$(date +%Y%m%d-%H%M%S)
BK="${ACELAB_BACKUP_DIR:-$HOME/AceLab-Backups}"; mkdir -p "$BK"
W="npx wrangler@latest"

echo "== 0. account + database check"
$W whoami | grep -iE "account|email" | sed -E 's/[[:alnum:]._%+-]+@[[:alnum:].-]+/<email hidden>/g' || true
$W d1 info acelab >/dev/null || { echo "STOP: D1 'acelab' not on this Cloudflare account"; exit 1; }
echo "== 1. tests"; (cd .. && npm test)
echo "== 2. backup live database -> $BK/acelab-$TS.sql (kept outside Git)"
$W d1 export acelab --remote --output "$BK/acelab-$TS.sql"
node survival.mjs snapshot "$BK/before-$TS.json"
echo "== 3. additive migrations not yet applied"
for f in migrations/m*.sql; do
  name=$(basename "$f")
  done=$($W d1 execute acelab --remote --json --command "SELECT COUNT(*) AS n FROM sqlite_master WHERE name='schema_migrations'" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].results[0].n))')
  if [ "$done" = "1" ]; then
    seen=$($W d1 execute acelab --remote --json --command "SELECT COUNT(*) AS n FROM schema_migrations WHERE name='$name'" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].results[0].n))')
    [ "$seen" = "1" ] && { echo "   $name already applied"; continue; }
  fi
  echo "   applying $name"; $W d1 execute acelab --remote --file "$f"
  $W d1 execute acelab --remote --command "INSERT OR IGNORE INTO schema_migrations (name, applied_at) VALUES ('$name', $(date +%s)000)"
done
echo "== 4. shared starter content (lessons/classes only)"; $W d1 execute acelab --remote --file seed.sql
echo "== 4b. Study Hub catalog (generated OUTSIDE the repo; repo is public)"
SH="${STUDYHUB_DIR:-$HOME/Developer/study-hub-live}"
if [ -d "$SH" ]; then
  node gen-catalog.mjs --studyhub "$SH" --out "$BK/catalog-$TS.sql"
  $W d1 execute acelab --remote --file "$BK/catalog-$TS.sql"
else echo "   skipped: $SH not found"; fi
echo "== 4c. Sam's private exam packs (owner-only; Drive folder 'Ace Lab - Exam Packs Dec 2026')"
EP="${EXAM_PACKS_DIR:-$(find "$HOME/Library/CloudStorage" -maxdepth 7 -type d -name 'Ace Lab - Exam Packs Dec 2026' 2>/dev/null | head -1)}"
if [ -n "$EP" ] && [ -d "$EP" ]; then
  PACKS=(); while IFS= read -r f; do PACKS+=("$f"); done < <(find "$EP" -type f -name 'pack-ACE-*.json' | sort)
  if [ ${#PACKS[@]} -gt 0 ]; then
    node gen-exam-packs.mjs --out "$BK/exam-packs-$TS.sql" "${PACKS[@]}"
    $W d1 execute acelab --remote --file "$BK/exam-packs-$TS.sql"
  else echo "   skipped: no pack-ACE-*.json in $EP"; fi
else echo "   skipped: exam packs folder not found (set EXAM_PACKS_DIR)"; fi
echo "== 4d. Grinch content mill packs (DRAFT: owner/admins only until QA marks them CLEARED)"
CM="${CONTENT_MILL_DIR:-$(find "$HOME/Library/CloudStorage" -maxdepth 8 -type d -iname 'ACE LAB CONTENT MILL' 2>/dev/null | head -1)}"
if [ -n "$CM" ] && [ -d "$CM" ]; then
  MILL=(); while IFS= read -r f; do MILL+=("$f"); done < <(find "$CM" -type f -name 'pack-ACE-*.json' ! -name 'pack-ACE-CST*' | sort)
  if [ ${#MILL[@]} -gt 0 ]; then
    node gen-packs.mjs --out "$BK/mill-packs-$TS.sql" "${MILL[@]}"
    $W d1 execute acelab --remote --file "$BK/mill-packs-$TS.sql" 2>&1 | tee "$BK/mill-packs-$TS.log"
    if grep -qiE "leftover buffer|error" "$BK/mill-packs-$TS.log"; then echo "STOP: content mill import did not finish (see $BK/mill-packs-$TS.log)"; exit 1; fi
  else echo "   skipped: no pack-ACE-*.json in $CM"; fi
else echo "   skipped: content mill folder not found (set CONTENT_MILL_DIR)"; fi
echo "== 5. build web app"; (cd .. && EXPO_PUBLIC_CHANNEL=production npx expo export --platform web --output-dir dist)
echo "== 6. deploy"; $W deploy
node survival.mjs snapshot "$BK/after-$TS.json"
echo "== 7. survival check"; node survival.mjs compare "$BK/before-$TS.json" "$BK/after-$TS.json"
echo "Done. Backup: $BK/acelab-$TS.sql"
