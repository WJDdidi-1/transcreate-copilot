import type { MessageDictionary } from "../messages.js";

export const es: MessageDictionary = {
  "app.name": "TransCreate Copilot",
  "app.taglineShort": "Escribe como un nativo, sin clave.",
  "app.taglineCommunity": "Escribe como un nativo de la comunidad.",

  "common.loading": "Cargando…",
  "common.settings": "Ajustes",
  "common.close": "Cerrar",
  "common.remove": "Quitar",
  "common.retry": "Reintentar",
  "common.test": "Probar",
  "common.testing": "Probando…",
  "common.detect": "Detectar",
  "common.detecting": "Escaneando…",
  "common.save": "Guardar ajustes",
  "common.saving": "Guardando…",
  "common.copied": "Copiado",
  "common.copy": "Copiar",
  "common.insert": "Insertar",
  "common.inserted": "Insertado",
  "common.delete": "Eliminar",
  "common.use": "Usar",
  "common.active": "Activo",
  "common.add": "Añadir",
  "common.show": "Mostrar",
  "common.hide": "Ocultar",
  "common.optional": "Opcional",

  "status.checking": "Comprobando…",
  "status.available": "Listo en este dispositivo",
  "status.downloadable": "Modelo no descargado",
  "status.downloading": "Modelo descargándose",
  "status.unavailable": "No disponible aquí",
  "status.unknown": "Compatibilidad desconocida",

  "language.auto": "Seguir el sistema (detección automática)",
  "language.search": "Buscar idiomas…",
  "language.noResults": "Ningún idioma coincide",
  "language.systemHint": "Detectado en tu navegador: {language}",

  "error.loadSettings": "No se pudieron cargar los ajustes",
  "error.couldNotSave": "No se pudo guardar",
  "error.ollamaNotDetected": "Ollama no detectado",
  "error.ollamaNoModels": "Ollama está en marcha, pero no hay modelos instalados",
  "error.ollamaNoModelsDetail":
    "Ejecuta `ollama pull llama3.2` (u otro modelo) en una terminal y vuelve a detectar.",
  "error.connectionFailed": "Error de conexión",
  "error.vibeCheckFailed": "Falló la comprobación de vibra",
  "error.transcreateFailed": "Falló la transcreación",
  "error.shortcutsBlocked":
    "Chrome se negó a abrir la página de atajos automáticamente. Abre {url} a mano o cópiala.",

  "success.savedTitle": "Ajustes guardados",
  "success.savedDetail":
    "El modo sin clave no necesita clave. Una clave personalizada solo vive en chrome.storage.local y se envía únicamente a tu endpoint.",
  "success.connectionTitle": "La conexión funciona",
  "success.connectionDetail": "{model} respondió en {latency} ms: «{reply}»",
  "success.ollamaFound": "Modelos locales encontrados: {count}",
  "success.ollamaFoundDetail":
    "Elige uno abajo. Ollama se ejecuta en este ordenador y no necesita clave de API.",

  "mode.zero.title": "Sin API (predeterminado)",
  "mode.zero.detail":
    "Primero la IA integrada de Chrome en el dispositivo y luego un puente de copiar/abrir IA web. Sin clave ni cuenta.",
  "mode.ollama.title": "Ollama local",
  "mode.ollama.detail":
    "Escanea los modelos instalados en este ordenador. Se ejecuta localmente y no necesita clave.",
  "mode.custom.title": "Clave de API propia",
  "mode.custom.detail": "Cualquier endpoint compatible con OpenAI con tu propia clave (BYOK).",
  "mode.zero.note":
    "No necesitas Base URL ni clave de API. El modelo integrado y el puente de IA web lo hacen todo.",

  "engine.browserAi.title": "IA integrada de Chrome · en el dispositivo",
  "engine.browserAi.detail":
    "El modelo se ejecuta localmente en Chrome. Nada sale de este ordenador.",
  "engine.ollama.title": "Ollama · {model}",
  "engine.ollama.detail":
    "Se ejecuta en este ordenador mediante localhost. Sin clave ni nube.",
  "engine.custom.title": "Tu API · {model}",
  "engine.custom.detail":
    "Se usa primero tu endpoint guardado. El puente sin clave sigue disponible como respaldo.",
  "engine.custom.detailDownloadable":
    "Se usa primero tu endpoint guardado. El modelo de Chrome aún se puede descargar después.",
  "engine.bridge.title": "Puente de IA web → {target}",
  "engine.bridge.detailDownloadable":
    "Se monta un superprompt completo en local y se abre en la IA web que elijas. Sin clave.",
  "engine.bridge.detail":
    "El modelo en el dispositivo de Chrome aún no está listo, así que el motor activo es el puente. Sin clave.",
  "engine.label.browserAi": "IA integrada de Chrome",
  "engine.label.ollama": "Ollama",
  "engine.label.custom": "tu API",
  "engine.label.bridge": "puente sin clave",

  "popup.loading": "Cargando…",
  "popup.badge": "v0.1",
  "popup.openSettings": "Abrir ajustes completos",
  "popup.help": "Cómo se usa",
  "popup.readinessZeroKey": "Listo desde el principio · Sin clave de API",
  "popup.readinessActive": "Listo · Tu modelo está activo",
  "popup.statusReady": "Listo · Sin clave",
  "popup.statusReadyActive": "Listo · Tu modelo está activo",
  "popup.statusBridge": "Puente: {target} ▸",
  "popup.statusEngine": "{engine} ▸",
  "popup.engineChromeAi": "Chrome AI",
  "popup.openEngineSettings": "Abrir ajustes del motor",
  "popup.uiToggle": "Cambiar idioma de la interfaz",
  "popup.uiChinese": "中",
  "popup.uiEnglish": "EN",
  "popup.nativeLabel": "Idioma nativo",
  "popup.personaPill": "Persona: {bio}",
  "popup.personaEmpty": "Sin persona · añadir una",
  "popup.personaSave": "Guardar",
  "popup.personaCancel": "Cancelar",
  "popup.quick.title": "Transcreación rápida",
  "popup.quick.platformAria": "Plataforma de destino",
  "popup.quick.placeholder":
    "Escribe un borrador en tu idioma nativo: un clic lo convierte en escritura nativa de la comunidad…",
  "popup.quick.generate": "✨ Generar / Abrir puente {target}",
  "popup.quick.generating": "Transcreando…",
  "popup.quick.bridgeNotice": "Prompt copiado: abriendo {target}…",
  "popup.quick.bridgeClipboard":
    "Prompt preparado. Abre {target} y pégalo; el portapapeles está bloqueado aquí.",
  "popup.quick.result": "Resultado",
  "popup.quick.hint":
    "Consejo: selecciona texto extranjero en Reddit / X para descifrar el tono, o pulsa ⌥⇧T para el panel",
  "popup.quick.settings": "Ajustes",
  "popup.webAiTitle": "IA web predeterminada",
  "popup.customCard": "+ IA web personalizada",
  "popup.customName": "Nombre personalizado",
  "popup.customUrl": "URL personalizada (admite {prompt})",
  "popup.customNamePlaceholder": "Mi asistente",
  "popup.customUrlPlaceholder": "https://example.com/chat?q={prompt}",
  "popup.customHint":
    "Pon {prompt} donde debe ir el prompt. Sin él, se copia el informe completo y se abre la URL simple.",
  "popup.nativeLangLabel": "Lengua materna predeterminada",
  "popup.nativeLangHint": "Las explicaciones y el contexto decodificado usan este idioma.",
  "popup.personaLabel": "Biografía de la persona creadora",
  "popup.personaHint":
    "Notas de contexto o voz. Se usan para mantener el personaje, nunca para inventar datos.",
  "popup.personaPlaceholder":
    "Desarrollador indie en Shanghái creando una herramienta de notas. Prefiere un inglés llano y algo autocrítico.",
  "popup.advanced": "Avanzado",
  "popup.advancedHint": "(usa tu propio modelo o API)",
  "popup.engineMode": "Modo de motor",
  "popup.ollamaBaseUrl": "Base URL de Ollama",
  "popup.ollamaBaseUrlHint": "Normalmente http://localhost:11434/v1. No necesita clave.",
  "popup.ollamaModel": "Modelo local",
  "popup.ollamaModelHintDetected": "Detectado en este ordenador. Elige uno.",
  "popup.ollamaModelHintEmpty":
    "Detecta modelos o escribe un nombre como llama3.2:latest.",
  "popup.ollamaModelChoose": "Elige un modelo detectado…",
  "popup.ollamaModelSaved": "{model} (guardado)",
  "popup.apiBaseUrl": "Base URL",
  "popup.apiBaseUrlHint":
    "Cualquier endpoint compatible con OpenAI; se añade /chat/completions.",
  "popup.apiKey": "Clave de API",
  "popup.apiKeyHint":
    "Solo se guarda en chrome.storage.local y se envía únicamente a tu endpoint.",
  "popup.apiModel": "Modelo",
  "popup.showKey": "Mostrar clave de API",
  "popup.hideKey": "Ocultar clave de API",
  "popup.footerDrawer": "Cajón",
  "popup.fullSettings": "Ajustes completos →",
  "popup.gotIt": "Entendido, ocultar",
  "popup.profileMissing":
    "Añade un perfil de API en los ajustes completos para usar una clave propia.",

  "settings.subtitle": "Escribe como un nativo, sin clave.",
  "settings.headerNoKeyNeeded": "Sin clave",
  "settings.headerLocalNoKey": "Local · sin clave",
  "settings.headerKeyConfigured": "Clave configurada",
  "settings.headerKeyOptional": "Clave opcional",
  "settings.sectionLanguage": "Idioma y región",
  "settings.sectionLanguageHint":
    "El idioma de la interfaz y el idioma en el que se escriben tus borradores y explicaciones.",
  "settings.uiLanguage": "Idioma de la interfaz",
  "settings.uiLanguageHint":
    "Automático sigue a tu navegador. Los cambios se aplican de inmediato cuando es posible.",
  "settings.nativeLanguage": "Lengua materna predeterminada",
  "settings.nativeLanguageHint":
    "La transcreación se dirige a este idioma. Automático sigue el idioma del sistema.",
  "settings.sectionEngines": "Motores de IA",
  "settings.sectionEnginesHint":
    "Elige un motor principal. Las rutas sin clave siempre quedan disponibles como respaldo.",
  "settings.zero.title": "Puente de IA web sin clave",
  "settings.zero.detail":
    "Sin cuenta, sin clave y sin servidor. TransCreate monta un informe completo y lo copia o abre la IA web que elijas.",
  "settings.zero.recheck": "Volver a comprobar",
  "settings.zero.builtIn": "IA integrada: {status}",
  "settings.zero.ollama": "Ollama: {status}",
  "settings.zero.ollamaDetected": "detectado ({count} modelos)",
  "settings.zero.ollamaNotDetected": "no detectado",
  "settings.builtIn.title": "IA integrada de Chrome",
  "settings.builtIn.detail":
    "Se ejecuta en el dispositivo dentro de Chrome. Sin red y sin clave.",
  "settings.builtIn.download": "Descargar modelo en el dispositivo",
  "settings.builtIn.startDownload": "Iniciar descarga",
  "settings.builtIn.downloading": "Descargando… {percent}%",
  "settings.builtIn.ready": "Modelo listo",
  "settings.builtIn.failed": "La descarga falló. Reintenta o usa otro motor.",
  "settings.builtIn.unavailable":
    "La API LanguageModel no está disponible en este navegador.",
  "settings.ollama.title": "Ollama local",
  "settings.ollama.detail":
    "Detecta automáticamente el daemon en este ordenador. Se ejecuta en local y nunca necesita clave.",
  "settings.ollama.baseUrl": "Base URL de Ollama",
  "settings.ollama.baseUrlHint":
    "Normalmente http://localhost:11434/v1. No necesita clave de API.",
  "settings.ollama.model": "Modelo local",
  "settings.ollama.modelDetectedHint":
    "Modelos detectados en esta máquina. Elige uno para generar.",
  "settings.ollama.modelEmptyHint":
    "Detecta modelos para listarlos o escribe un nombre instalado como llama3.2:latest.",
  "settings.ollama.modelChoose": "Elige un modelo detectado…",
  "settings.ollama.modelSaved": "{model} (guardado)",
  "settings.custom.title": "API externa personalizada",
  "settings.custom.detail":
    "Guarda varios perfiles compatibles con OpenAI y cambia entre ellos.",
  "settings.profiles.empty": "Aún no hay perfiles. Añade tu primer endpoint abajo.",
  "settings.profiles.active": "Perfil activo",
  "settings.profiles.use": "Usar",
  "settings.profiles.name": "Nombre del perfil",
  "settings.profiles.namePlaceholder": "Pasarela del trabajo",
  "settings.profiles.baseUrl": "Base URL",
  "settings.profiles.baseUrlHint":
    "Cualquier endpoint compatible con OpenAI. Se añade /chat/completions.",
  "settings.profiles.apiKey": "Clave de API",
  "settings.profiles.apiKeyHint":
    "Se guarda en chrome.storage.local y se envía solo a este endpoint.",
  "settings.profiles.model": "Nombre del modelo",
  "settings.profiles.modelPlaceholder": "gpt-4o-mini",
  "settings.profiles.saveNew": "Guardar como perfil nuevo",
  "settings.profiles.saveProfile": "Guardar perfil",
  "settings.profiles.editHint": "Editando «{name}».",
  "settings.profiles.newHint": "Crea un perfil compatible con OpenAI.",
  "settings.profiles.testHint": "Prueba el perfil activo antes de depender de él.",
  "settings.profiles.testActive": "Probar perfil activo",
  "settings.profiles.unnamed": "Perfil sin nombre",
  "settings.profiles.defaultName": "Perfil predeterminado",
  "settings.webAi": "IA web predeterminada",
  "settings.webAiHint":
    "El puente sin clave abre este sitio con el informe completo.",
  "settings.sectionPersona": "Persona creadora y valores predeterminados",
  "settings.tone": "Tono predeterminado",
  "settings.personaBio": "Biografía de la persona",
  "settings.personaHint":
    "Tu contexto, producto o voz. Mantiene las variantes en personaje y nunca se usa para inventar datos.",
  "settings.personaPlaceholder":
    "Desarrollador indie en Shanghái creando una herramienta de notas para investigadores. Prefiere un inglés llano y algo autocrítico.",
  "settings.autoInsert": "Insertar automáticamente en el editor",
  "settings.autoInsertHint":
    "Cuando haya tres variantes, inserta la primera en el editor enfocado automáticamente.",
  "settings.sectionShortcuts": "Atajos y sitios compatibles",
  "settings.shortcut": "Atajo en la página",
  "settings.shortcutValue": "⌥⇧T en Mac · Alt+Shift+T en el resto",
  "settings.openShortcuts": "Abrir ajustes de atajos de Chrome",
  "settings.copyUrl": "Copiar URL",
  "settings.copiedUrl": "URL copiada",
  "settings.shortcutsUrl": "chrome://extensions/shortcuts",
  "settings.supportedSites": "Sitios compatibles",
  "settings.sitesHint":
    "El cajón en la página y la comprobación de vibra solo aparecen en estas comunidades.",
  "settings.footerVersion": "v0.1.0 · MIT · sin clave primero",
  "settings.footerPrivacy": "Sin analíticas. Sin servidores. Sin cuentas.",
  "settings.modeLegend": "Motor principal",

  "tone.casual": "Informal",
  "tone.technical": "Técnico",
  "tone.storytelling": "Narrativo",
  "toneHint.casual": "Natural y conversacional",
  "toneHint.technical": "Preciso, con pruebas primero",
  "toneHint.storytelling": "Una historia breve y honesta",

  "platform.reddit.badge": "Modo comunidad Reddit · anti-venta dura activado",
  "platform.reddit.note": "cultura 9:1 · sin voz de lanzamiento",
  "platform.x.badge": "Modo publicación de X",
  "platform.x.note": "gancho primero · sin secuestrar hilos",
  "platform.producthunt.badge": "Modo Product Hunt · voz de maker",
  "platform.producthunt.note": "primer comentario listo · sin spam de lanzamiento",
  "platform.generic.badge": "Modo {platform}",
  "platform.generic.note": "escritura nativa de la comunidad",

  "quickStart.title": "Cómo se usa",
  "quickStart.subtitle": "Tres pasos de una publicación extranjera a una respuesta nativa.",
  "quickStart.hide": "Entendido, ocultar",
  "quickStart.step1.title": "1 · Abre una comunidad objetivo",
  "quickStart.step1.body":
    "La extensión solo funciona en Reddit, X y Product Hunt. Abre una de ellas primero.",
  "quickStart.step2.title": "2 · Descifra la vibra",
  "quickStart.step2.body":
    "Selecciona cualquier publicación o respuesta extranjera y pulsa ✨ Leer la vibra, o usa la cápsula flotante.",
  "quickStart.step3.title": "3 · Escribe como un nativo",
  "quickStart.step3.body":
    "Pulsa el atajo o el botón flotante, pega tu borrador y obtén tres variantes nativas, o abre tu IA web.",
  "quickStart.openX": "Abrir X",
  "quickStart.openReddit": "Abrir Reddit",
  "quickStart.openProductHunt": "Abrir Product Hunt",

  "marker.readVibe": "Leer la vibra",
  "marker.aria": "Leer la vibra del texto seleccionado de {platform}",
  "vibe.title": "Comprobación de vibra",
  "vibe.aria": "Resultado de la comprobación de vibra",
  "vibe.close": "Cerrar la comprobación de vibra",
  "vibe.failed": "Falló la comprobación de vibra",
  "vibe.vibeTemperature": "Vibra y temperatura",
  "vibe.betweenLines": "Entre líneas:",
  "vibe.slang": "Jerga descifrada",
  "vibe.noSlang": "No hay jerga que descifrar en esta publicación.",
  "vibe.replyAngles": "Ángulos de respuesta",
  "vibe.clickToUse": "clic para usar",
  "vibe.use": "usar →",
  "vibe.openDrawer": "Abrir el cajón completo con este contexto →",
  "vibe.temperature.heated": "Caldeado",
  "vibe.temperature.warm": "Cálido",
  "vibe.temperature.cool": "Frío",
  "vibe.temperature.neutral": "Neutro",

  "drawer.title": "TransCreate",
  "drawer.tuned": "ajustado para {platform}",
  "drawer.openSettings": "Abrir ajustes",
  "drawer.collapse": "Plegar cajón",
  "drawer.loadingSettings": "Cargando tus ajustes…",
  "drawer.contextAttached": "Contexto descifrado adjunto",
  "drawer.draftLabel": "Tu borrador en {language}",
  "drawer.chars": "{count} caracteres",
  "drawer.placeholder":
    "Pega lo que quieres decir en {language}. Mantenemos la intención y reconstruimos la entrega para {platform}.",
  "drawer.tone": "Tono",
  "drawer.toneHint": "conmutador segmentado suave",
  "drawer.generate": "Generar 3 variantes",
  "drawer.generating": "Transcreando para {platform}…",
  "drawer.buildSuperPrompt": "Crear superprompt sin clave",
  "drawer.shortcutHint": "⌘/Ctrl + Enter para generar · ⌥⇧T para alternar",
  "drawer.generatingTitle":
    "Leyendo la cultura de {platform} y reescribiendo tres ángulos…",
  "drawer.variants": "3 variantes",
  "drawer.angle": "ángulo {index}",
  "drawer.whatChanged": "Qué cambió",
  "drawer.whyItWorks": "Por qué funciona:",
  "drawer.culturalWatch": "⚠ Ojo cultural:",
  "drawer.moreWarnings": "Más avisos culturales",
  "drawer.cliches": "Clichés de IA bloqueados o sustituidos",
  "drawer.noCliches": "No se detectaron clichés de IA en este borrador.",
  "drawer.noWarning": "No se detectó ninguna mina cultural concreta para este ángulo.",
  "drawer.footerZeroKey": "Sin clave primero · clave opcional",
  "drawer.footerToggle": "alternar",
  "drawer.launcherTitle": "Abrir TransCreate para {platform} (Alt+Shift+T)",
  "drawer.launcherAria": "Abrir TransCreate para {platform}",
  "drawer.dialogAria": "TransCreate para {platform}",
  "drawer.notice.clipboardBlocked":
    "El portapapeles está bloqueado en esta página. Selecciona el texto y cópialo a mano.",
  "drawer.notice.inserted": "Insertado en el campo enfocado.",
  "drawer.notice.copiedInstead":
    "No había ningún campo editable enfocado, así que se copió la variante.",
  "drawer.notice.noField":
    "No había ningún campo editable enfocado. Copia la variante a mano.",
  "drawer.notice.bridgePrefilled":
    "Se abrió {target} con el prompt prerrellenado. También se copió el prompt completo.",
  "drawer.notice.bridgeOpened":
    "Se abrió {target}. El prompt completo está copiado: pégalo en el chat.",
  "drawer.notice.replyLoaded":
    "Ángulo de respuesta cargado en el borrador. Edítalo antes de publicar.",
  "drawer.bridgeReason":
    "Montado en local con las reglas de la plataforma y la lista negra anti-IA.",
  "drawer.engineFallbackReason":
    "Aún no hay un motor de IA configurado, así que este prompt está listo para una IA web.",
  "drawer.bridgeFallbackReason":
    "El informe de vibra se monta en local con las reglas de la comunidad.",
  "drawer.customFallbackReason":
    "La URL de la IA web personalizada no es válida, así que se abrió ChatGPT.",

  "bridge.label": "Puente sin clave",
  "bridge.title": "Superprompt listo",
  "bridge.assembled": "Montado en local · {chars} caracteres · sin clave enviada",
  "bridge.copied": "✓ Copiado",
  "bridge.providerNoPrefill":
    "El proveedor no puede prerrellenar un prompt, así que se copió el informe completo para pegarlo.",
  "bridge.copyOpen": "Copiar y abrir {target}",
  "bridge.open": "Abrir {target}",
  "bridge.copyOnly": "Copiar solo el prompt",
  "bridge.copiedClipboard": "✓ Copiado al portapapeles",
  "bridge.settings": "Ajustes",

  "webai.custom": "+ IA web personalizada",
  "webai.customAria": "IA web personalizada",
  "webai.customNamePlaceholder": "Mi asistente interno",
  "webai.customUrlPlaceholder": "https://example.com/chat?q={prompt}",
  "webai.customHint":
    "Usa {prompt} donde debe aparecer la pregunta. Sin él, se copia el superprompt completo.",
  "webai.customEmptyName": "IA web personalizada",
};
