# Datamodellritare

Ritar databasdiagram i SSMS-stil från SQL och visar vad en ändring gör med datamodellen: nya, ändrade och borttagna tabeller, kolumner och främmande nycklar.

Allt körs i webbläsaren i en enda HTML-fil. Inget installeras


## Kom igång

1. Öppna länken ovan, eller ladda ner `index.html` och öppna den lokalt i Edge, Chrome eller Firefox.
2. Rita för hand: lägg till tabeller, rutor och text med knapparna uppe till höger. Dra från en kolumn eller kant till en annan för att rita en linje. Allt ändras i panelen till höger.
3. Eller skriv: klistra in nuvarande schema under **1. Nuvarande schema**, till exempel från SSMS (**Tasks → Generate Scripts**), och ändringarna under **2. Ändringar** som vanlig T-SQL.

Första gången visas ett exempel med en biblioteksdatabas.

## Två sorters diagram

- **Datamodell**: tabeller och främmande nycklar, ritade från SQL eller för hand.
- **Bild**: rutor och pilar, till exempel vem som gör vad. Skrivs i ett enkelt textformat eller ritas för hand:

```
kolumn VEM
medlem: Medlem | lånar böcker
kolumn TABELL
t_lan*: Lan | ExemplarId, MedlemId
medlem -> t_lan: lånar
```

`id*:` framhäver en ruta, `=>` är en framhävd pil och `..>` en streckad pil.

Ett projekt kan innehålla flera diagram. Text och ritning går att växla mellan: **Rita upp** ritar från texten och behåller platserna, **Hämta från ritningen** skriver tillbaka texten.

## Vad tolkas

| Var | SQL |
|---|---|
| Schema och ändringar | `CREATE TABLE` med kolumner, `PRIMARY KEY` och `FOREIGN KEY` |
| Schema och ändringar | `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY / PRIMARY KEY` |
| Ändringar | `ALTER TABLE … ADD` (kolumner), `DROP COLUMN`, `ALTER COLUMN`, `DROP CONSTRAINT` |
| Ändringar | `DROP TABLE` |

Allt annat (index, procedurer, `SET`, `GO`) hoppas över.

## Funktioner

- Vyerna **Ändringar**, **Före** och **Efter**.
- Färgkodning: ny tabell eller kolumn (grön), ändrad tabell eller typ (gul), tas bort (röd, överstruken). Nya främmande nycklar ritas gröna och borttagna streckade.
- **Bara berörda tabeller** visar ändrade tabeller och deras grannar.
- **Nycklar och ändringar** döljer kolumner som varken är nycklar eller ändrade.
- Dra tabeller för att flytta dem, eller välj **Ordna automatiskt**.
- Klicka på en kolumn för att markera den som ny eller borttagen för hand. Dubbelklicka på tabellnamnet för att markera hela tabellen.
- Mörkt och ljust tema.
- Exportera till PNG eller SVG, eller kopiera bilden direkt. Spara och öppna projekt som JSON. Projekt från den gamla versionen går att öppna.
- Ångra och gör om med Ctrl+Z och Ctrl+Y.
- Allt sparas automatiskt i webbläsarens lokala lagring.

## Begränsningar

- Tolkningen är byggd för T-SQL (SQL Server). Andra dialekter fungerar delvis.
- Tabeller identifieras på namn utan schema, så `dbo.Kund` och `sales.Kund` räknas som samma tabell.
- Linjer mellan tabeller som ligger långt ifrån varandra kan gå bakom andra tabeller. Flytta tabellerna för att få en ren bild.

## Bygga

Källkoden ligger i [app/](app/) (React, TypeScript, Vite, React Flow, Tailwind).

```
cd app
npm install
npm run dev      # utvecklingsserver
npm run build    # bygger dist/index.html, en fil med allt
```

Kopiera `app/dist/index.html` till `index.html` i roten för att uppdatera sidan.

Den första versionen finns kvar i [v1.html](v1.html).

## Licens

MIT, se [LICENSE](LICENSE).
