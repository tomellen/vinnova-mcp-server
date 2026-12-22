# Vinnova MCP Server

En MCP-server (Model Context Protocol) för Vinnovas öppna projektdata. Den körs på din egen dator och kopplas in i Claude-appen eller ChatGPT-appen för datorer.

| Var | Fungerar den? |
|---|---|
| Claude-appen för datorer | Ja |
| ChatGPT-appen för datorer | Bör fungera enligt [OpenAIs dokumentation](https://learn.chatgpt.com/docs/extend/mcp.md), men är inte testad |
| claude.ai eller chatgpt.com i webbläsaren | Nej |
| Mobilapparna | Nej |

## Verktyg

| Verktyg | Gör |
|---|---|
| `search_vinnova_projects` | Söker på koordinator, sökord, projektstart och belopp. Ger antal träffar, total summa och en sida med projekt. |
| `get_vinnova_project` | Hämtar alla uppgifter om ett projekt via diarienummer, t.ex. `2010-01996`. |
| `get_organization_projects` | Projekt som en organisation koordinerar, med summa och matchade namnvarianter. |
| `get_vinnova_statistics` | Antal, summor, största koordinatorer och fördelning per startår. Tar samma filter som sökningen. |

## Vad datan inte innehåller

* Bara **koordinatorn** anges, inte övriga deltagare.
* **Kommun, län och organisationsnummer** finns inte. En sökning på "Malmö" matchar organisationsnamn, inte var organisationen ligger.
* Namn stavas olika ("Malmö stad", "Malmö kommun"). Statistiken slår bara ihop skillnader i stora och små bokstäver.
* Beviljat bidrag gäller hela projektet.

## Kom igång, steg för steg

Du behöver inte kunna programmera. Räkna med en kvart. Du gör det här en gång.

Guiden är testad på Mac med Claude-appen. Stegen för Windows och ChatGPT är inte testade. På en jobbdator kan du behöva be IT om lov att installera program.

### 1. Installera Node.js

Node.js är programmet som kör servern. Ladda ner versionen märkt **LTS** från [nodejs.org](https://nodejs.org/) och installera den som vilket program som helst.

### 2. Hämta servern

1. Gå till [github.com/tomellen/vinnova-mcp-server](https://github.com/tomellen/vinnova-mcp-server).
2. Klicka på den gröna knappen **Code** och välj **Download ZIP**.
3. Packa upp filen och flytta mappen till en plats där den får ligga kvar, till exempel din hemmapp. **Flyttar eller tar du bort mappen senare slutar servern fungera.**

### 3. Öppna ett terminalfönster i mappen

Terminalen är ett fönster där du skriver kommandon.

* **Mac:** öppna programmet **Terminal**. Skriv `cd ` (med mellanslag efter), dra mappen från Finder till fönstret och tryck Enter.
* **Windows:** öppna mappen i Utforskaren, högerklicka på en tom yta och välj **Öppna i terminal**.

### 4. Förbered servern

Kopiera ett kommando i taget, klistra in det i terminalen och tryck Enter. Vänta tills det är klart innan du tar nästa.

```bash
npm install
```

```bash
npm run build
```

```bash
npm run sync
```

Det sista hämtar alla projekt från Vinnova (cirka 80 MB) och tar 3–4 minuter. Det är klart när det står `Klart: … projekt sparade.`

### 5. Ta reda på två sökvägar

Apparna behöver veta var Node.js och servern finns. Skriv i samma terminalfönster:

* **Mac:** `which node` och sedan `pwd`
* **Windows:** `where.exe node` och sedan `cd`

Det första svaret är **sökvägen till Node**, till exempel `/usr/local/bin/node` eller `C:\Program Files\nodejs\node.exe`. Det andra är **mappens sökväg**. Lägg till `/build/index.js` efter den, så har du **sökvägen till servern**.

### 6a. Koppla in i Claude-appen

1. Öppna **Settings** (Inställningar) och välj **Developer**.
2. Klicka på **Edit Config**. Filen `claude_desktop_config.json` visas. Öppna den i en textredigerare.
3. Om filen är tom eller bara innehåller `{}`, ersätt allt med texten nedan och byt ut de två sökvägarna:

```json
{
  "mcpServers": {
    "vinnova": {
      "command": "/usr/local/bin/node",
      "args": ["/Users/dittnamn/vinnova-mcp-server-main/build/index.js"]
    }
  }
}
```

   I Windows skriver du snedstreck åt det här hållet: `C:/Program Files/nodejs/node.exe`.

   Finns det redan innehåll i filen, lägg bara till `vinnova`-delen under `mcpServers`, med ett kommatecken mot det som står före. Spara en kopia av filen först.

4. Spara, avsluta Claude helt (Mac: Cmd+Q) och öppna igen.
5. Öppna en ny chatt, klicka på **+** vid meddelanderutan och välj **Connectors**. Där ska `vinnova` finnas.

### 6b. Koppla in i ChatGPT-appen

1. Öppna **Settings** och välj **MCP servers**.
2. Klicka på **Add server**.
3. Ge den namnet `vinnova` och välj **STDIO**.
4. Ange sökvägen till Node som kommando och sökvägen till servern som argument.
5. Spara och välj **Restart**.
6. Skriv `/mcp` i meddelanderutan för att se att `vinnova` är ansluten.

OpenAIs dokumentation säger inte om servern går att använda i vanlig chatt eller bara i Codex-delen av appen. Fungerar den inte i chatten, prova i Codex.

### 7. Prova

> Sök i Vinnova efter projekt om cirkulär ekonomi som startade 2023.

Appen kan be dig godkänna att verktyget används första gången.

### Uppdatera servern

Data uppdateras av sig själv. För en ny version av servern: ladda ner ZIP-filen igen, lägg mappen på samma plats och kör `npm install` och `npm run build`.

## Testa utan Claude

```bash
npx @modelcontextprotocol/inspector node build/index.js
```

Inspector är ett testverktyg för utvecklare. `npm test` kör testerna.

## Exempelfrågor

Se [EXAMPLES.md](EXAMPLES.md).

## API-källa och cache

Data hämtas från `https://data.vinnova.se/api/projekt/{datum}`, där datumet betyder **ändrade från och med**, inte projektstart. Datan är fri att använda (Public Domain Mark).

Servern svarar alltid från den lokala kopian. Är den äldre än ett dygn hämtas ändringar i bakgrunden, och en gång i månaden hämtas allt på nytt. Varje svar anger när kopian uppdaterades (`dataUpdated`). Enskilda projekt slås upp direkt i API:et. Mappen kan ändras med miljövariabeln `VINNOVA_CACHE_DIR`.

## Felsökning

| Problem | Gör så här |
|---|---|
| `command not found: node` eller `npm` | Stäng terminalen och öppna den igen efter installationen av Node.js. |
| `vinnova` syns inte i appen | Kontrollera de två sökvägarna, att `build/index.js` finns och att du avslutade appen helt. |
| Verktyget svarar att data hämtas | Vänta några minuter, eller kör `npm run sync`. |
| Appen slutar starta servern efter ändring i konfigurationsfilen | Kontrollera kommatecken och citattecken, eller lägg tillbaka din kopia av filen. |

Annars: [öppna ett ärende på GitHub](https://github.com/tomellen/vinnova-mcp-server/issues).

## Licens

MIT
