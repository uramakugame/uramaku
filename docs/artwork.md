# Current character portraits and card text

In a match, select **Art · Ink on Ivory ⇄** to see **Ember**. Select it again to switch back. On small screens the control is in the match menu. The choice is local to the browser and is saved under `uramaku-artwork` when storage is available. The default is Ink on Ivory.

## Ember

The eight WebP portraits in `public/assets/portraits/ember/` come from the approved **Ember Final / Art-only** set, including the corrected rooftop Assassin. Each complete 1254 × 1254 illustration was resized without cropping using `cwebp -resize 704 704 -q 87 -m 6 -sharp_yuv`. The `ember` section of the artwork manifest records the source and output hashes. The shared catalog uses the same role IDs and game text for both sets. Card backs and general action icons stay the same.

## Ink on Ivory

The six base portraits are cropped from All_Cards_Warmer.png, supplied by the user on November 20, 2026. Each artwork crop is 620 × 670 pixels and is encoded as a quality-90 JPEG. The crop removes the sheet gutters and printed title/rules area for the game's localized labels.

The artwork manifest records the sheet hash, crop bounds, dimensions and output hash for each role. Player cards, action cards, the rules reference, discovered influences and the tutorial use these shared portraits. docs/assets/card-artwork-preview.png contains the full supplied warmer sheet.

The home page fan uses three approved character portraits. Keep the supplied rooftop banner at `public/assets/images/lobby-banner.png` for legacy game backgrounds. Its dimensions and source hash remain in the artwork manifest.

English action and counter names and descriptions in shared/i18n.js reproduce the printed card text. Japanese descriptions translate that wording. Shared role definitions supply the descriptions to tooltips and the rules table.


## Approved card backs

The three approved 300 dpi PNGs are 822 × 1122 pixels without bleed. Their original bytes and SHA-256 hashes are recorded in `public/assets/card-backs/`. Centered cover scaling and the existing 10% darkening apply to hands, decks and flips. The prior bleed compensation has been removed.

| Asset | Use |
| --- | --- |
| `standard.png` | Standard back with Factions off |
| `order.png` | Gold back for Order |
| `underworld.png` | Purple back for Veil |

## Seasons

In Ink on Ivory, Shrine Maiden and Abbot use the approved 825 × 1125 face exports. The original files remain intact. The portrait window in `public/css/season-table.css` keeps the printed rules outside the artwork area so the interface can display the correct ability text for the current season. All eight roles share the same portrait catalog. The original base portraits and lobby banner remain unchanged.
