# SimpleCalendar
[![Electron](https://img.shields.io/badge/Electron-44-47848f?style=flat-square)](https://www.electronjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square)](https://www.typescriptlang.org)
[![Coverage](https://img.shields.io/badge/Coverage-100%25-brightgreen?style=flat-square)](#tests)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

Mein persönlicher Kalender für Windows, im Mac-Look. Die Windows-Kalender-App ist bei mir einfach abgestürzt, und auf einen Kalender im Browser hatte ich keine Lust. Also eine eigene App: lebt im Tray, speichert lokal in SQLite, braucht kein Konto, keine Cloud und keine Telemetrie.

---

<img src="docs/month-light.png" width="49%"> <img src="docs/month-dark.png" width="49%">
<img src="docs/week-light.png" width="49%"> <img src="docs/week-dark.png" width="49%">
<img src="docs/day-light.png" width="49%"> <img src="docs/day-dark.png" width="49%">
<img src="docs/event-dialog-light.png" width="49%"> <img src="docs/event-dialog-dark.png" width="49%">

---
## Funktionen

- Monats-, Wochen- und Tagesansicht mit Drag & Drop
- Termine mit Endzeit, ganztägig, acht Farben, Notiz und Erinnerung per Windows-Benachrichtigung
- Deutsche Feiertage, bundesweit oder mit Bundesland
- Aktuelles Wetter über Open-Meteo, ohne API-Key
- Dark Mode nach System oder manuell
- Alle Daten liegen in einer SQLite-Datenbank unter `%APPDATA%\simplecalendar`
- Optionaler KI-Zugriff über MCP: Assistenten wie Claude können Termine lesen, anlegen, ändern und löschen

## Installation

Installer aus dem aktuellen [Release](../../releases/latest) herunterladen und ausführen. Die App startet nach der Installation automatisch mit Windows und lebt im Tray. Schließen blendet das Fenster nur aus, Beenden geht über das Tray-Menü.

> !!Der Installer ist nicht signiert, Windows SmartScreen fragt beim ersten Start nach!!

Deinstallieren geht über die Windows-Einstellungen unter **Apps** oder über `Uninstall SimpleCalendar.exe` im Installationsordner.

## KI-Zugriff (MCP)

SimpleCalendar bringt einen eingebauten [MCP](https://modelcontextprotocol.io)-Server mit. Damit kannst du einem KI-Assistenten einfach sagen „trag mir Freitag 14 Uhr Zahnarzt ein“ oder „lösch den Termin morgen früh“, und der Kalender aktualisiert sich sofort.

1. In den Einstellungen **KI-Zugriff über MCP erlauben** anhaken und sichern.
2. Die Einstellungen erneut öffnen: Dort stehen **Adresse** und **Token** (anklicken markiert den ganzen Wert).
3. Den Assistenten wie unten verbinden. SimpleCalendar muss dafür laufen, im Tray reicht.

Der Server ist nur auf diesem Rechner erreichbar (`127.0.0.1`), jede Anfrage braucht das Token, und er ist standardmäßig aus. Der Assistent bekommt vier Werkzeuge: `list_events`, `create_event`, `update_event` und `delete_event`, inklusive Serienterminen (einzelner Termin oder ganze Serie).

**Claude Code**

```bash
claude mcp add --transport http simplecalendar http://127.0.0.1:47821/mcp --header "Authorization: Bearer <TOKEN>"
```

**Cursor und andere Clients mit HTTP-Unterstützung** (`mcp.json`)

```json
{
  "mcpServers": {
    "simplecalendar": {
      "url": "http://127.0.0.1:47821/mcp",
      "headers": { "Authorization": "Bearer <TOKEN>" }
    }
  }
}
```

**Claude Desktop und andere Clients, die nur stdio sprechen** (`claude_desktop_config.json`)

Die Installation enthält eine kleine Brücke, die stdio an den laufenden Kalender weiterreicht. Node.js muss dafür nicht installiert sein. `<NAME>` ist dein Windows-Benutzername.

```json
{
  "mcpServers": {
    "simplecalendar": {
      "command": "C:\\Users\\<NAME>\\AppData\\Local\\Programs\\simplecalendar\\SimpleCalendar.exe",
      "args": ["C:\\Users\\<NAME>\\AppData\\Local\\Programs\\simplecalendar\\resources\\app.asar\\out\\main\\mcpBridge.js"],
      "env": {
        "ELECTRON_RUN_AS_NODE": "1",
        "SIMPLECALENDAR_MCP_URL": "http://127.0.0.1:47821/mcp",
        "SIMPLECALENDAR_MCP_TOKEN": "<TOKEN>"
      }
    }
  }
}
```

Assistenten, die nur Server aus dem Internet erreichen (zum Beispiel ChatGPT im Browser), können sich nicht verbinden, weil der Kalender bewusst nur lokal lauscht.

## Entwicklung

Voraussetzung: Node.js 24 oder neuer.

```bash
npm run dev              # Watch-Build, Electron startet bei Änderungen neu
npm run typecheck        # TypeScript prüfen
npm test                 # Unit- und Integrationstests
npm run test:unit        # nur Unit-Tests
npm run test:integration # nur Integrationstests: echte SQLite-Datenbank, echte Oberfläche in happy-dom
npm run test:coverage    # alle Vitest-Tests mit Coverage, Bericht unter coverage/index.html
npm run test:e2e         # End-to-End-Tests gegen die gebaute App
npm run check            # alles nacheinander
```

Nach Änderungen am Schema in `src/main/storage/schema.ts` erzeugt `npm run db:generate` eine neue Migration unter `drizzle/`, die beim nächsten Start automatisch angewendet wird.

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org). The application is pending; releases stay unsigned until it is approved.

- Committers and reviewers: [YasinY](https://github.com/YasinY)
- Approvers: [YasinY](https://github.com/YasinY)

Every release is built by [GitHub Actions](.github/workflows/release.yml) from a tagged commit of this repository.

**Privacy policy:** This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. It has no account, no cloud sync and no telemetry. Two functions contact other systems:

- Update check: on start the app asks GitHub Releases for a newer version. This can be switched off in the settings.
- Weather: once a city is chosen in the settings, the app asks [Open-Meteo](https://open-meteo.com) for the current weather at that city's coordinates. The city list itself ships with the app.

## Lizenz

[MIT](LICENSE). Die gebündelte Schrift Inter steht unter der [SIL Open Font License](assets/fonts/LICENSE-Inter.txt).
