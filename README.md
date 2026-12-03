# Datamodellritare

Ritar databasdiagram i SSMS-stil från SQL och visar vad en ändring gör med datamodellen: nya, ändrade och borttagna tabeller, kolumner och främmande nycklar.

Allt körs i webbläsaren i en enda HTML-fil. Inget installeras och inget skickas någonstans.

**Öppna verktyget:** https://alext96.github.io/datamodellritare/

## Kom igång

1. Öppna länken ovan, eller ladda ner `index.html` och öppna den lokalt i Edge, Chrome eller Firefox.
2. Klistra in nuvarande schema under **1. Nuvarande schema**, till exempel från SSMS: högerklicka på databasen och välj **Tasks → Generate Scripts**.
3. Skriv ändringarna under **2. Ändringar** som vanlig T-SQL.

Första gången visas ett exempel med en biblioteksdatabas.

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
- Exportera till PNG eller SVG. Spara och öppna projekt som JSON.
- Allt sparas automatiskt i webbläsarens lokala lagring.

## Begränsningar

- Tolkningen är byggd för T-SQL (SQL Server). Andra dialekter fungerar delvis.
- Tabeller identifieras på namn utan schema, så `dbo.Kund` och `sales.Kund` räknas som samma tabell.
- Linjer mellan tabeller som ligger långt ifrån varandra kan gå bakom andra tabeller. Flytta tabellerna för att få en ren bild.

## Licens

MIT, se [LICENSE](LICENSE).
