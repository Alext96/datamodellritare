# Datamodellritare 2

Ritar datamodeller (tabeller med kolumner och relationer, som i SSMS) och bilder med rutor och pilar. Du kan rita för hand, skriva SQL eller textformatet, eller blanda.

Färdigbyggd fil att öppna direkt i webbläsaren: `index.html` i repots rot. Den behöver ingen server eller installation.

## Utveckla

```
npm install
npm run dev      # http://localhost:5173
npm run build    # skapar dist/index.html, en enda fil
```

Kopiera `dist/index.html` till `../Datamodellritare-v2.html` efter en ändring.

## Så fungerar det

- Ett projekt har flera diagram. Varje diagram är en **datamodell** eller en **bild**.
- **Skriva:** datamodeller ritas upp från SQL (schema + ändringar ger Ändringar/Före/Efter). Bilder ritas upp från textformatet (`kolumn`, `id: Rubrik | rad`, `a -> b: text`). Med "Rita medan du skriver" uppdateras ritningen direkt.
- **Rita för hand:** lägg till tabell, ruta eller text uppe till höger. Dra från en punkt på en tabellrad till en rad i en annan tabell för att skapa en relation, eller mellan rutor för att skapa en pil. Ändra det markerade i panelen till höger.
- Har du ritat för hand och vill fortsätta skriva: **Hämta från ritningen**. Ritar du upp från texten igen behålls platserna för tabeller och rutor med samma namn.
- Export: Kopiera bild (för att klistra in i Confluence), PNG, SVG. Projekt sparas som JSON. Projektfiler från den gamla Datamodellritare.html kan också öppnas.
- Allt sparas automatiskt i webbläsaren.

## Kod

| Fil | Innehåll |
|---|---|
| `src/lib/render.ts` | Ritar noder, linjer och hela bilden som SVG. Samma kod för ritytan och exporten |
| `src/lib/sql.ts` | SQL-tolken och jämförelsen före/efter |
| `src/lib/pic.ts` | Textformatet för bilder, åt båda hållen |
| `src/lib/store.ts` | Projekt, ångra/gör om, autosparning, gamla projektfiler |
| `src/components/Canvas.tsx` | Ritytan (React Flow) |
| `src/components/Inspector.tsx` | Egenskaper för det markerade |
| `src/components/Sidebar.tsx` | Diagramlistan och textrutorna |
