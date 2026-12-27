# Wat dit is

Dit is de onaangepaste inhoud van `budget-tracker-design-system.zip` (v10,
2026-09-29), de export uit Claude Design System die als bron dient voor de
integratie in deze app. v10 verschilt van v9 (2026-09-24, waarop de integratie
gebouwd is) alleen in `Sparkline`: een `fill`-variant en de laatste stip die niet
meer door de rand van de viewBox wordt afgesneden - zie `docs/roadmap.md`. Ongewijzigd overgenomen zodat een latere sessie kan
naslaan wat het systeem letterlijk voorschreef, zonder de zip te hoeven
uitpakken — zie `EXPORT.md` voor de inhoudsopgave en `README.md` voor het
brand book (layout, tokens, densiteit, motion, iconografie).

**Dit is niet wat de app gebruikt.** De app laadt nooit `components/bundle.js`
of `components/bundle.css` rechtstreeks — elke component is een eigen
TSX-herimplementatie in `frontend/src/components/ui.tsx` (en de andere
componentbestanden daar), op een verbatim port van `bundle.css` in
`frontend/src/components/design-system.css`. Zie `docs/roadmap.md` (zoek op
"Design system v9 geïntegreerd") voor de fasering, de vier gemelde bugs en de
bewuste afwijkingen van deze export.

**Bij twijfel wat een component hoort te doen: dit is de bron**, niet het
geheugen van een eerdere sessie. `components/<Naam>/README.md` heeft de
regels per component, `components/<Naam>/preview.html` de live referentie
(open lokaal in een browser).

Een volgende export vervangt deze map in zijn geheel in plaats van erin te
patchen — het is een snapshot, geen doorlopend gesynchroniseerde bron.
