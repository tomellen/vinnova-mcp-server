# Vinnova MCP Server

En MCP-server (Model Context Protocol) för Vinnovas öppna projektdata. Den körs lokalt och fungerar med Claude Desktop och andra MCP-klienter som startar servrar över stdio.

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

## Installation

### Förutsättningar

Innan du börjar måste du ha följande installerat:

* **Node.js** (version 18 eller senare) - [Ladda ner från nodejs.org](https://nodejs.org/)
* **Git** - [Ladda ner från git-scm.com](https://git-scm.com/)

Du kan verifiera att de är installerade genom att köra:
```bash
node --version
npm --version
git --version
```

### Steg 1: Klona repositoryt

Välj en plats på din dator där du vill spara projektet (t.ex. `~/projects` eller `~/Desktop`), öppna Terminal/Kommandotolken och kör:

```bash
git clone https://github.com/tomellen/vinnova-mcp-server
cd vinnova-mcp-server
```

### Steg 2: Installera och bygg

```bash
npm install
npm run build
```

Efter detta kommer en `build`-mapp att skapas med den kompilerade servern.

### Steg 3: Hämta datan

```bash
npm run sync
```

Hämtar alla projekt (cirka 80 MB, ungefär 3–4 minuter) till `~/.cache/vinnova-mcp/projekt.json`. Steget är frivilligt: annars börjar servern hämta när den startar, och verktygen svarar under tiden att hämtningen pågår.

`npm test` kör testerna.

## Konfiguration för Claude Desktop

### macOS

1. Öppna `~/Library/Application Support/Claude/claude_desktop_config.json` i en textredigerare
2. Lägg till följande (byt ut `/path/to/vinnova-mcp-server` mot den faktiska sökvägen där du klonarde repositoryt):

```json
{
  "mcpServers": {
    "vinnova": {
      "command": "node",
      "args": ["/path/to/vinnova-mcp-server/build/index.js"]
    }
  }
}
```

**Exempel**: Om du klonaide i din hemkatalog skulle det vara:
```json
{
  "mcpServers": {
    "vinnova": {
      "command": "node",
      "args": ["/Users/dittnamn/vinnova-mcp-server/build/index.js"]
    }
  }
}
```

3. Spara filen och starta om Claude Desktop helt (stäng och öppna igen)

### Windows

1. Öppna `%APPDATA%\Claude\claude_desktop_config.json` i en textredigerare (använd Notepad eller en annan textredigerare)
2. Lägg till följande (byt ut `C:\path\to\vinnova-mcp-server` mot din faktiska sökväg):

```json
{
  "mcpServers": {
    "vinnova": {
      "command": "node",
      "args": ["C:\\path\\to\\vinnova-mcp-server\\build\\index.js"]
    }
  }
}
```

**Exempel**: Om du klonaide i `C:\Users\DittNamn\Documents` skulle det vara:
```json
{
  "mcpServers": {
    "vinnova": {
      "command": "node",
      "args": ["C:\\Users\\DittNamn\\Documents\\vinnova-mcp-server\\build\\index.js"]
    }
  }
}
```

3. Spara filen och starta om Claude Desktop helt (stäng och öppna igen)

### Linux

1. Öppna `~/.config/Claude/claude_desktop_config.json` i en textredigerare
2. Lägg till samma JSON som macOS-exemplet ovan, men använd din Linux-sökväg:

```json
{
  "mcpServers": {
    "vinnova": {
      "command": "node",
      "args": ["/home/dittnamn/vinnova-mcp-server/build/index.js"]
    }
  }
}
```

3. Spara filen och starta om Claude Desktop helt

### Verifiera att det fungerar

Efter att Claude Desktop startar om bör du se ett Vinnova-icon i Claude-chats. Om du inte ser det, se **Felsökning** nedan.

## Testa utan Claude

```bash
npx @modelcontextprotocol/inspector node build/index.js
```

Inspector är ett testverktyg och kopplar inte servern till ChatGPT. ChatGPT kräver en server som nås över nätet, vilket den här inte är.

## Exempelfrågor

Se [EXAMPLES.md](EXAMPLES.md).

## API-källa och cache

Data hämtas från `https://data.vinnova.se/api/projekt/{datum}`, där datumet betyder **ändrade från och med**, inte projektstart. Datan är fri att använda (Public Domain Mark).

Servern svarar alltid från den lokala kopian. Är den äldre än ett dygn hämtas ändringar i bakgrunden, och en gång i månaden hämtas allt på nytt. Varje svar anger när kopian uppdaterades (`dataUpdated`). Enskilda projekt slås upp direkt i API:et. Mappen kan ändras med miljövariabeln `VINNOVA_CACHE_DIR`.

## Felsökning

### Vinnova-ikonen visas inte i Claude Desktop

**Problem**: Efter att ha lagt till MCP-servern och startat om Claude Desktop ser du inte Vinnova-verktyget.

**Lösningar**:

1. **Verifiera sökvägen**: Öppna `claude_desktop_config.json` igen och kontrollera att sökvägen är helt korrekt och att filen `build/index.js` finns på den platsen.

2. **Verifiera byggning**: Gå tillbaka till `vinnova-mcp-server`-mappen och kör:
   ```bash
   npm run build
   ```
   Se till att det inte finns några felmeddelanden.

3. **Kontrollera Node.js**: Verifiera att `node build/index.js` fungerar korrekt i terminalen (utan fel).

4. **Visa dolda filer**: På macOS och Linux kan du behöva visa dolda filer för att hitta `.config`-mappen:
   - macOS: Tryck `Cmd+Shift+.` i Finder
   - Linux: Använd `ls -la` i terminalen

5. **Starta om fullständigt**: Stäng Claude Desktop helt (inte bara minimeringen) och starta den igen.

### Fel vid körning

**Problem**: `command not found: node` eller liknande fel

**Lösning**: Node.js är inte installerat eller är inte i din PATH. Installera Node.js från https://nodejs.org/

**Problem**: `ENOENT: no such file or directory`

**Lösning**: Sökvägen i `claude_desktop_config.json` är felaktig. Verifiera den igen.

### Claude kan inte hitta verktyget

**Problem**: MCP-servern startar men Claude hittar inte Vinnova-verktyget i sökresultat.

**Lösning**: 
- Starta om Claude Desktop igen
- Testa att skriva "Vinnova" i en chat för att se om auto-complete visar verktyget

### Andra problem

Om du stöter på andra problem:

1. Kontrollera att du är online och kan nå https://data.vinnova.se/api/projekt/
2. Kolla Vinnovas API-status
3. Öppna ett issue på GitHub: https://github.com/tomellen/vinnova-mcp-server/issues

## Licens

MIT
