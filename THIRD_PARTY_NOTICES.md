# Third-party notices

This site redistributes small amounts of data and two fonts made by others.

## cooking-density (densities in data/densities.json)

Densities (grams per millilitre), count weights and USDA FoodData Central IDs for the ingredients this site uses were copied from cooking-density, https://github.com/KaladinX/cooking-density, file `data/ingredients.json` at commit `3998d90da73053f1948f66aeacc924e5b7690a4c`. Only the fields this site needs were kept.

```
MIT License

Copyright (c) 2026 KieranVR

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## USDA FoodData Central

cooking-density derives its densities from USDA FoodData Central, SR Legacy (April 2018), https://fdc.nal.usda.gov/. USDA FoodData Central data is in the public domain (CC0 1.0).

## ExactCup Ingredient Density Dataset (cross-check figures)

The `crossCheck.gramsPerUsCup` figures in `data/densities.json` come from the Ingredient Density Dataset by ExactCup (https://exactcup.github.io/), https://github.com/exactcup/ingredient-density-dataset, commit `699ae7e543a26c8a2d7d83c315472a54e6a87d6f`, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/.

Changes made: only the grams-per-US-cup figure for nine ingredients was kept, and it is used only to cross-check the cooking-density figures (shown on the site's "How the amounts are checked" page). No other ExactCup data is included.

## Fonts

Atkinson Hyperlegible (Braille Institute of America) and IBM Plex Mono (IBM) are installed from the `@fontsource/atkinson-hyperlegible` and `@fontsource/ibm-plex-mono` npm packages and copied into `dist/assets/fonts/` by the build. Both are licensed under the SIL Open Font License 1.1; the licence files are copied next to the font files.
