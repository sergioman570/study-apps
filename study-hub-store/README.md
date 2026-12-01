# Ace Lab (Study Hub store edition)

The sellable Study Hub app for Google Play, the App Store and the web. It's built with Expo and **Expo Router only**, and it's separate from Sam's personal Study Hub: none of his course content, private files or keys are in here.

## How content gets in
1. Grinch writes Subject Library docs (DRAFT).
2. Grizz QA-clears a pack and drops it in Drive › STUDY HUB STORE › PACKS READY.
3. Price downloads the cleared Docs as plain text into one folder and runs:
   `node tools/convert-subject.mjs <folder> --pack SL2-CIVICS-ALL --subject Civics --family "Social Sciences" --status CLEARED --qa-by Grizz --qa-date 2026-12-01`
   This builds the whole subject: lessons, quick checks, drills, flashcards, practice questions, activities, games, glossary, cheat sheet, worked examples, study guide and mock exam. The report lists anything missing or unparsed. (`npm run convert` handles a single drills doc.)
4. `npm run packs:index && npm run check:packs`

Release gate: production builds only show packs with `qa.status: CLEARED`, and the EAS production build runs `npm run check:release`, which fails if any pack isn't cleared or has an unresolved CHECK or an unconfirmed licence. SAMPLE packs show only in dev/preview, with a "SAMPLE · NOT FOR RELEASE" badge.

## Commands
- `npm test`: converter, validator and quiz tests
- `npm run typecheck`, `npm run lint`
- `npm run build:web`: static web build in `dist/`
- iOS/Android: EAS (`eas.json`). The `preview` profile makes an installable Android **APK**, and `production` makes store builds. **No EAS build, submit or deploy happens without Sam's GO.**

## Not done yet (build 2)
- AdMob banners/interstitials: needs Sam's AdMob account; Google test IDs until then. `src/components/ad-slot.tsx`
- The real remove-ads purchase (RevenueCat or expo-iap): needs the store accounts and the product. `src/lib/purchases.ts`. The price is never in the code.
- App name, icon and store art.
