import type { MessageDictionary } from "../messages.js";

export const de: MessageDictionary = {
  "app.name": "TransCreate Copilot",
  "app.taglineShort": "Schreib wie ein Einheimischer — ohne Schlüssel.",
  "app.taglineCommunity": "Schreib wie ein Einheimischer der Community.",

  "common.loading": "Wird geladen…",
  "common.settings": "Einstellungen",
  "common.close": "Schließen",
  "common.remove": "Entfernen",
  "common.retry": "Erneut versuchen",
  "common.test": "Testen",
  "common.testing": "Wird getestet…",
  "common.detect": "Erkennen",
  "common.detecting": "Suche läuft…",
  "common.save": "Einstellungen speichern",
  "common.saving": "Wird gespeichert…",
  "common.copied": "Kopiert",
  "common.copy": "Kopieren",
  "common.insert": "Einfügen",
  "common.inserted": "Eingefügt",
  "common.delete": "Löschen",
  "common.use": "Verwenden",
  "common.active": "Aktiv",
  "common.add": "Hinzufügen",
  "common.show": "Anzeigen",
  "common.hide": "Ausblenden",
  "common.optional": "Optional",

  "status.checking": "Wird geprüft…",
  "status.available": "Auf diesem Gerät bereit",
  "status.downloadable": "Modell nicht heruntergeladen",
  "status.downloading": "Modell wird heruntergeladen",
  "status.unavailable": "Hier nicht verfügbar",
  "status.unknown": "Unterstützung unbekannt",

  "language.auto": "System folgen (automatische Erkennung)",
  "language.search": "Sprachen suchen…",
  "language.noResults": "Keine passende Sprache",
  "language.systemHint": "Im Browser erkannt: {language}",

  "error.loadSettings": "Einstellungen konnten nicht geladen werden",
  "error.couldNotSave": "Speichern fehlgeschlagen",
  "error.ollamaNotDetected": "Ollama nicht erkannt",
  "error.ollamaNoModels": "Ollama läuft, aber es sind keine Modelle installiert",
  "error.ollamaNoModelsDetail":
    "Führe `ollama pull llama3.2` (oder ein anderes Modell) im Terminal aus und erkenne dann erneut.",
  "error.connectionFailed": "Verbindung fehlgeschlagen",
  "error.vibeCheckFailed": "Vibe-Check fehlgeschlagen",
  "error.transcreateFailed": "Transcreation fehlgeschlagen",
  "error.shortcutsBlocked":
    "Chrome hat es abgelehnt, die Tastenkürzel-Seite automatisch zu öffnen. Öffne {url} manuell oder kopiere die Adresse.",

  "success.savedTitle": "Einstellungen gespeichert",
  "success.savedDetail":
    "Der schlüssellose Modus braucht keinen Schlüssel. Ein eigener Schlüssel liegt nur in chrome.storage.local und wird ausschließlich an deinen Endpunkt gesendet.",
  "success.connectionTitle": "Verbindung funktioniert",
  "success.connectionDetail": "{model} antwortete in {latency} ms: „{reply}“",
  "success.ollamaFound": "Lokale Modelle gefunden: {count}",
  "success.ollamaFoundDetail":
    "Wähle unten eines aus. Ollama läuft auf diesem Computer und braucht keinen API-Schlüssel.",

  "mode.zero.title": "Keine API (Standard)",
  "mode.zero.detail":
    "Zuerst Chromes integrierte On-Device-KI, dann eine Kopieren/Öffnen-Web-KI-Brücke. Kein Schlüssel, kein Konto.",
  "mode.ollama.title": "Lokales Ollama",
  "mode.ollama.detail":
    "Durchsucht installierte Modelle auf diesem Computer. Läuft lokal und braucht keinen Schlüssel.",
  "mode.custom.title": "Eigener API-Schlüssel",
  "mode.custom.detail":
    "Jeder OpenAI-kompatible Endpunkt mit deinem eigenen Schlüssel (BYOK).",
  "mode.zero.note":
    "Keine Base URL und kein API-Schlüssel nötig. Das integrierte Modell und die Web-KI-Brücke erledigen alles.",

  "engine.browserAi.title": "Chrome integrierte KI · auf dem Gerät",
  "engine.browserAi.detail":
    "Das Modell läuft lokal in Chrome. Nichts verlässt diesen Computer.",
  "engine.ollama.title": "Ollama · {model}",
  "engine.ollama.detail":
    "Läuft über localhost auf diesem Computer. Kein Schlüssel, keine Cloud.",
  "engine.custom.title": "Deine API · {model}",
  "engine.custom.detail":
    "Dein gespeicherter Endpunkt wird zuerst genutzt. Die schlüssellose Brücke bleibt als Rückfall verfügbar.",
  "engine.custom.detailDownloadable":
    "Dein gespeicherter Endpunkt wird zuerst genutzt. Das Chrome-Modell kann später noch heruntergeladen werden.",
  "engine.bridge.title": "Web-KI-Brücke → {target}",
  "engine.bridge.detailDownloadable":
    "Ein vollständiger Super-Prompt wird lokal zusammengestellt und in der gewählten Web-KI geöffnet. Ohne Schlüssel.",
  "engine.bridge.detail":
    "Das On-Device-Modell von Chrome ist noch nicht bereit, daher ist die Brücke die aktive Engine. Ohne Schlüssel.",
  "engine.label.browserAi": "Chrome integrierte KI",
  "engine.label.ollama": "Ollama",
  "engine.label.custom": "deine API",
  "engine.label.bridge": "schlüssellose Brücke",

  "popup.loading": "Wird geladen…",
  "popup.badge": "v0.1",
  "popup.openSettings": "Vollständige Einstellungen öffnen",
  "popup.help": "So funktioniert es",
  "popup.readinessZeroKey": "Sofort bereit · Kein API-Schlüssel",
  "popup.readinessActive": "Bereit · Dein Modell ist aktiv",
  "popup.statusReady": "Bereit · Kein Schlüssel",
  "popup.statusReadyActive": "Bereit · Dein Modell ist aktiv",
  "popup.statusBridge": "Brücke: {target} ▸",
  "popup.statusEngine": "{engine} ▸",
  "popup.engineChromeAi": "Chrome AI",
  "popup.openEngineSettings": "Engine-Einstellungen öffnen",
  "popup.uiToggle": "Oberflächensprache wechseln",
  "popup.uiChinese": "中",
  "popup.uiEnglish": "EN",
  "popup.nativeLabel": "Muttersprache",
  "popup.personaPill": "Persona: {bio}",
  "popup.personaEmpty": "Keine Persona · hinzufügen",
  "popup.personaSave": "Speichern",
  "popup.personaCancel": "Abbrechen",
  "popup.quick.title": "Schnelle Transkreation",
  "popup.quick.platformAria": "Zielplattform",
  "popup.quick.placeholder":
    "Schreibe einen Entwurf in deiner Muttersprache — ein Klick macht daraus community-natives Schreiben…",
  "popup.quick.generate": "✨ Generieren / {target}-Brücke öffnen",
  "popup.quick.generating": "Transkreation…",
  "popup.quick.bridgeNotice": "Prompt kopiert — {target} wird geöffnet…",
  "popup.quick.bridgeClipboard":
    "Prompt zusammengestellt. Öffne {target} und füge ihn ein — die Zwischenablage ist hier blockiert.",
  "popup.quick.result": "Ergebnis",
  "popup.quick.hint":
    "Tipp: Markiere auf Reddit / X fremden Text, um den Ton zu entschlüsseln, oder drücke ⌥⇧T für den Drawer",
  "popup.quick.settings": "Einstellungen",
  "popup.webAiTitle": "Standard-Web-KI",
  "popup.customCard": "+ Eigene Web-KI",
  "popup.customName": "Eigener Name",
  "popup.customUrl": "Eigene URL (unterstützt {prompt})",
  "popup.customNamePlaceholder": "Mein Assistent",
  "popup.customUrlPlaceholder": "https://example.com/chat?q={prompt}",
  "popup.customHint":
    "Setze {prompt} dorthin, wo der Prompt erscheinen soll. Ohne ihn wird das vollständige Briefing kopiert und die einfache URL geöffnet.",
  "popup.nativeLangLabel": "Standard-Muttersprache",
  "popup.nativeLangHint": "Erklärungen und dekodierter Kontext nutzen diese Sprache.",
  "popup.personaLabel": "Creator-Persona",
  "popup.personaHint":
    "Hintergrund- oder Stilnotizen. Halten die Varianten im Charakter und erfinden nie Fakten.",
  "popup.personaPlaceholder":
    "Indie-Entwickler in Shanghai baut ein Notiztool. Bevorzugt schlichtes, leicht selbstironisches Englisch.",
  "popup.advanced": "Erweitert",
  "popup.advancedHint": "(eigenes Modell oder eigene API verwenden)",
  "popup.engineMode": "Engine-Modus",
  "popup.ollamaBaseUrl": "Ollama Base URL",
  "popup.ollamaBaseUrlHint": "Meist http://localhost:11434/v1. Kein Schlüssel nötig.",
  "popup.ollamaModel": "Lokales Modell",
  "popup.ollamaModelHintDetected": "Auf diesem Computer erkannt. Wähle eines.",
  "popup.ollamaModelHintEmpty":
    "Modelle erkennen oder einen Namen wie llama3.2:latest eingeben.",
  "popup.ollamaModelChoose": "Erkanntes Modell wählen…",
  "popup.ollamaModelSaved": "{model} (gespeichert)",
  "popup.apiBaseUrl": "Base URL",
  "popup.apiBaseUrlHint":
    "Jeder OpenAI-kompatible Endpunkt; /chat/completions wird angehängt.",
  "popup.apiKey": "API-Schlüssel",
  "popup.apiKeyHint":
    "Wird nur in chrome.storage.local gespeichert und ausschließlich an deinen Endpunkt gesendet.",
  "popup.apiModel": "Modell",
  "popup.showKey": "API-Schlüssel anzeigen",
  "popup.hideKey": "API-Schlüssel ausblenden",
  "popup.footerDrawer": "Drawer",
  "popup.fullSettings": "Vollständige Einstellungen →",
  "popup.gotIt": "Verstanden, ausblenden",
  "popup.profileMissing":
    "Füge in den vollständigen Einstellungen ein API-Profil hinzu, um einen eigenen Schlüssel zu nutzen.",

  "settings.subtitle": "Schreib wie ein Einheimischer — ohne Schlüssel.",
  "settings.headerNoKeyNeeded": "Kein Schlüssel nötig",
  "settings.headerLocalNoKey": "Lokal · kein Schlüssel",
  "settings.headerKeyConfigured": "Schlüssel eingerichtet",
  "settings.headerKeyOptional": "Schlüssel optional",
  "settings.sectionLanguage": "Sprache & Region",
  "settings.sectionLanguageHint":
    "Die Oberflächensprache und die Sprache, in der deine Entwürfe und Erklärungen verfasst werden.",
  "settings.uiLanguage": "Oberflächensprache",
  "settings.uiLanguageHint":
    "Automatisch folgt deinem Browser. Änderungen gelten sofort, wo es möglich ist.",
  "settings.nativeLanguage": "Standard-Muttersprache",
  "settings.nativeLanguageHint":
    "Die Transcreation zielt auf diese Sprache. Automatisch folgt der Systemsprache.",
  "settings.sectionEngines": "KI-Engines",
  "settings.sectionEnginesHint":
    "Wähle eine Haupt-Engine. Die schlüssellosen Wege bleiben immer als Rückfall verfügbar.",
  "settings.zero.title": "Schlüssellose Web-KI-Brücke",
  "settings.zero.detail":
    "Kein Konto, kein Schlüssel, kein Server. TransCreate stellt ein vollständiges Briefing zusammen und kopiert es oder öffnet die gewählte Web-KI.",
  "settings.zero.recheck": "Erneut prüfen",
  "settings.zero.builtIn": "Integrierte KI: {status}",
  "settings.zero.ollama": "Ollama: {status}",
  "settings.zero.ollamaDetected": "erkannt ({count} Modelle)",
  "settings.zero.ollamaNotDetected": "nicht erkannt",
  "settings.builtIn.title": "Chrome integrierte KI",
  "settings.builtIn.detail":
    "Läuft auf dem Gerät innerhalb von Chrome. Kein Netzwerk, kein Schlüssel.",
  "settings.builtIn.download": "On-Device-Modell herunterladen",
  "settings.builtIn.startDownload": "Download starten",
  "settings.builtIn.downloading": "Wird heruntergeladen… {percent} %",
  "settings.builtIn.ready": "Modell bereit",
  "settings.builtIn.failed":
    "Download fehlgeschlagen. Versuche es erneut oder nutze eine andere Engine.",
  "settings.builtIn.unavailable":
    "Die LanguageModel-API ist in diesem Browser nicht verfügbar.",
  "settings.ollama.title": "Lokales Ollama",
  "settings.ollama.detail":
    "Erkennt den Daemon auf diesem Computer automatisch. Läuft lokal und braucht nie einen Schlüssel.",
  "settings.ollama.baseUrl": "Ollama Base URL",
  "settings.ollama.baseUrlHint":
    "Meist http://localhost:11434/v1. Kein API-Schlüssel nötig.",
  "settings.ollama.model": "Lokales Modell",
  "settings.ollama.modelDetectedHint":
    "Modelle auf dieser Maschine erkannt. Wähle eines zum Generieren.",
  "settings.ollama.modelEmptyHint":
    "Erkenne Modelle, um sie aufzulisten, oder gib einen installierten Namen wie llama3.2:latest ein.",
  "settings.ollama.modelChoose": "Erkanntes Modell wählen…",
  "settings.ollama.modelSaved": "{model} (gespeichert)",
  "settings.custom.title": "Eigene externe API",
  "settings.custom.detail":
    "Speichere mehrere OpenAI-kompatible Profile und wechsle zwischen ihnen.",
  "settings.profiles.empty":
    "Noch keine Profile. Füge unten deinen ersten Endpunkt hinzu.",
  "settings.profiles.active": "Aktives Profil",
  "settings.profiles.use": "Verwenden",
  "settings.profiles.name": "Profilname",
  "settings.profiles.namePlaceholder": "Arbeits-Gateway",
  "settings.profiles.baseUrl": "Base URL",
  "settings.profiles.baseUrlHint":
    "Jeder OpenAI-kompatible Endpunkt. /chat/completions wird angehängt.",
  "settings.profiles.apiKey": "API-Schlüssel",
  "settings.profiles.apiKeyHint":
    "Liegt in chrome.storage.local und wird nur an diesen Endpunkt gesendet.",
  "settings.profiles.model": "Modellname",
  "settings.profiles.modelPlaceholder": "gpt-4o-mini",
  "settings.profiles.saveNew": "Als neues Profil speichern",
  "settings.profiles.saveProfile": "Profil speichern",
  "settings.profiles.editHint": "„{name}“ wird bearbeitet.",
  "settings.profiles.newHint": "Ein neues OpenAI-kompatibles Profil erstellen.",
  "settings.profiles.testHint": "Teste das aktive Profil, bevor du dich darauf verlässt.",
  "settings.profiles.testActive": "Aktives Profil testen",
  "settings.profiles.unnamed": "Unbenanntes Profil",
  "settings.profiles.defaultName": "Standardprofil",
  "settings.webAi": "Standard-Web-KI",
  "settings.webAiHint":
    "Die schlüssellose Brücke öffnet diese Seite mit dem vollständigen Briefing.",
  "settings.sectionPersona": "Creator-Persona & Standardwerte",
  "settings.tone": "Standard-Ton",
  "settings.personaBio": "Persona-Bio",
  "settings.personaHint":
    "Dein Hintergrund, Produkt oder Stil. Hält Varianten im Charakter und wird nie zum Erfinden von Fakten genutzt.",
  "settings.personaPlaceholder":
    "Indie-Entwickler in Shanghai baut ein Notiztool für Forschende. Bevorzugt schlichtes, leicht selbstironisches Englisch.",
  "settings.autoInsert": "Automatisch in den Editor einfügen",
  "settings.autoInsertHint":
    "Sobald drei Varianten bereit sind, wird die erste automatisch in den fokussierten Editor eingefügt.",
  "settings.sectionShortcuts": "Tastenkürzel & unterstützte Seiten",
  "settings.shortcut": "Tastenkürzel in der Seite",
  "settings.shortcutValue": "⌥⇧T auf dem Mac · Alt+Shift+T sonst",
  "settings.openShortcuts": "Chrome-Tastenkürzel öffnen",
  "settings.copyUrl": "URL kopieren",
  "settings.copiedUrl": "URL kopiert",
  "settings.shortcutsUrl": "chrome://extensions/shortcuts",
  "settings.supportedSites": "Unterstützte Seiten",
  "settings.sitesHint":
    "Der In-Page-Drawer und der Vibe-Check erscheinen nur in diesen Communities.",
  "settings.footerVersion": "v0.1.0 · MIT · schlüssellos zuerst",
  "settings.footerPrivacy": "Keine Analyse. Keine Server. Keine Konten.",
  "settings.modeLegend": "Haupt-Engine",

  "tone.casual": "Locker",
  "tone.technical": "Technisch",
  "tone.storytelling": "Erzählend",
  "toneHint.casual": "Natürlich, gesprächig",
  "toneHint.technical": "Präzise, Belege zuerst",
  "toneHint.storytelling": "Eine knappe, ehrliche Geschichte",

  "platform.reddit.badge": "Reddit-Community-Modus · Anti-Hard-Sell an",
  "platform.reddit.note": "9:1-Kultur · keine Launch-Stimme",
  "platform.x.badge": "X-Post-Modus",
  "platform.x.note": "Hook zuerst · kein Thread-Jacking",
  "platform.producthunt.badge": "Product-Hunt-Modus · Maker-Stimme",
  "platform.producthunt.note": "erster Kommentar bereit · kein Launch-Spam",
  "platform.generic.badge": "{platform}-Modus",
  "platform.generic.note": "community-natives Schreiben",

  "quickStart.title": "So funktioniert es",
  "quickStart.subtitle": "Drei Schritte vom fremdsprachigen Post zur nativen Antwort.",
  "quickStart.hide": "Verstanden, ausblenden",
  "quickStart.step1.title": "1 · Ziel-Community öffnen",
  "quickStart.step1.body":
    "Die Erweiterung läuft nur auf Reddit, X und Product Hunt. Öffne zuerst eine davon.",
  "quickStart.step2.title": "2 · Vibe entschlüsseln",
  "quickStart.step2.body":
    "Markiere einen fremdsprachigen Post oder eine Antwort und klicke auf ✨ Vibe lesen — oder nutze die schwebende Kapsel.",
  "quickStart.step3.title": "3 · Wie ein Einheimischer schreiben",
  "quickStart.step3.body":
    "Drücke das Tastenkürzel oder den schwebenden Button, füge deinen Entwurf ein und erhalte drei native Varianten — oder öffne deine Web-KI.",
  "quickStart.openX": "X öffnen",
  "quickStart.openReddit": "Reddit öffnen",
  "quickStart.openProductHunt": "Product Hunt öffnen",

  "marker.readVibe": "Vibe lesen",
  "marker.aria": "Vibe des markierten {platform}-Textes lesen",
  "vibe.title": "Vibe-Check",
  "vibe.aria": "Ergebnis des Vibe-Checks",
  "vibe.close": "Vibe-Check schließen",
  "vibe.failed": "Vibe-Check fehlgeschlagen",
  "vibe.vibeTemperature": "Vibe & Temperatur",
  "vibe.betweenLines": "Zwischen den Zeilen:",
  "vibe.slang": "Slang entschlüsselt",
  "vibe.noSlang": "In diesem Post musste kein Slang entschlüsselt werden.",
  "vibe.replyAngles": "Antwortwinkel",
  "vibe.clickToUse": "klicken zum Verwenden",
  "vibe.use": "verwenden →",
  "vibe.openDrawer": "Vollständigen Drawer mit diesem Kontext öffnen →",
  "vibe.temperature.heated": "Hitzig",
  "vibe.temperature.warm": "Warm",
  "vibe.temperature.cool": "Kühl",
  "vibe.temperature.neutral": "Neutral",

  "drawer.title": "TransCreate",
  "drawer.tuned": "auf {platform} abgestimmt",
  "drawer.openSettings": "Einstellungen öffnen",
  "drawer.collapse": "Drawer einklappen",
  "drawer.loadingSettings": "Einstellungen werden geladen…",
  "drawer.contextAttached": "Dekodierter Kontext angehängt",
  "drawer.draftLabel": "Dein Entwurf auf {language}",
  "drawer.chars": "{count} Zeichen",
  "drawer.placeholder":
    "Füge ein, was du auf {language} sagen willst. Wir behalten die Absicht und bauen die Form für {platform} neu.",
  "drawer.tone": "Ton",
  "drawer.toneHint": "weicher Segment-Schalter",
  "drawer.generate": "3 Varianten generieren",
  "drawer.generating": "Transcreation für {platform}…",
  "drawer.buildSuperPrompt": "Schlüssellosen Super-Prompt bauen",
  "drawer.shortcutHint": "⌘/Strg + Enter zum Generieren · ⌥⇧T zum Umschalten",
  "drawer.generatingTitle":
    "{platform}-Kultur lesen und drei Winkel neu schreiben…",
  "drawer.variants": "3 Varianten",
  "drawer.angle": "Winkel {index}",
  "drawer.whatChanged": "Was sich änderte",
  "drawer.whyItWorks": "Warum es funktioniert:",
  "drawer.culturalWatch": "⚠ Kultureller Hinweis:",
  "drawer.moreWarnings": "Weitere kulturelle Warnungen",
  "drawer.cliches": "Blockierte / ersetzte KI-Floskeln",
  "drawer.noCliches": "In diesem Entwurf wurden keine KI-Floskeln erkannt.",
  "drawer.noWarning":
    "Für diesen Winkel wurde keine konkrete kulturelle Mine erkannt.",
  "drawer.footerZeroKey": "Schlüssellos zuerst · Schlüssel optional",
  "drawer.footerToggle": "umschalten",
  "drawer.launcherTitle": "TransCreate für {platform} öffnen (Alt+Shift+T)",
  "drawer.launcherAria": "TransCreate für {platform} öffnen",
  "drawer.dialogAria": "TransCreate für {platform}",
  "drawer.notice.clipboardBlocked":
    "Die Zwischenablage ist auf dieser Seite blockiert. Markiere den Text und kopiere ihn manuell.",
  "drawer.notice.inserted": "In das fokussierte Feld eingefügt.",
  "drawer.notice.copiedInstead":
    "Kein bearbeitbares Feld war fokussiert, daher wurde die Variante kopiert.",
  "drawer.notice.noField":
    "Kein bearbeitbares Feld war fokussiert. Kopiere die Variante manuell.",
  "drawer.notice.bridgePrefilled":
    "{target} wurde mit vorausgefülltem Prompt geöffnet. Der vollständige Prompt ist ebenfalls kopiert.",
  "drawer.notice.bridgeOpened":
    "{target} wurde geöffnet. Der vollständige Prompt ist kopiert — füge ihn in den Chat ein.",
  "drawer.notice.replyLoaded":
    "Antwortwinkel in den Entwurf geladen. Bearbeite ihn vor dem Posten.",
  "drawer.bridgeReason":
    "Lokal aus den Plattformregeln und der Anti-KI-Blacklist zusammengestellt.",
  "drawer.engineFallbackReason":
    "Es ist noch keine KI-Engine eingerichtet, dieser Prompt ist daher bereit für eine Web-KI.",
  "drawer.bridgeFallbackReason":
    "Das Vibe-Briefing wird lokal mit den Community-Regeln zusammengestellt.",
  "drawer.customFallbackReason":
    "Die URL der eigenen Web-KI ist ungültig, daher wurde stattdessen ChatGPT geöffnet.",

  "bridge.label": "Schlüssellose Brücke",
  "bridge.title": "Super-Prompt bereit",
  "bridge.assembled": "Lokal zusammengestellt · {chars} Zeichen · kein Schlüssel gesendet",
  "bridge.copied": "✓ Kopiert",
  "bridge.providerNoPrefill":
    "Der Anbieter kann keinen Prompt vorausfüllen, daher wurde das vollständige Briefing zum Einfügen kopiert.",
  "bridge.copyOpen": "Kopieren & {target} öffnen",
  "bridge.open": "{target} öffnen",
  "bridge.copyOnly": "Nur Prompt kopieren",
  "bridge.copiedClipboard": "✓ In die Zwischenablage kopiert",
  "bridge.settings": "Einstellungen",

  "webai.custom": "+ Eigene Web-KI",
  "webai.customAria": "Eigene Web-KI",
  "webai.customNamePlaceholder": "Mein interner Assistent",
  "webai.customUrlPlaceholder": "https://example.com/chat?q={prompt}",
  "webai.customHint":
    "Nutze {prompt} dort, wo die Frage erscheinen soll. Ohne ihn wird der vollständige Super-Prompt kopiert.",
  "webai.customEmptyName": "Eigene Web-KI",
};
