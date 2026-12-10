import type { MessageDictionary } from "../messages.js";

export const fr: MessageDictionary = {
  "app.name": "TransCreate Copilot",
  "app.taglineShort": "Écrivez comme un natif — sans clé.",
  "app.taglineCommunity": "Écrivez comme un natif de la communauté.",

  "common.loading": "Chargement…",
  "common.settings": "Réglages",
  "common.close": "Fermer",
  "common.remove": "Retirer",
  "common.retry": "Réessayer",
  "common.test": "Tester",
  "common.testing": "Test en cours…",
  "common.detect": "Détecter",
  "common.detecting": "Analyse…",
  "common.save": "Enregistrer les réglages",
  "common.saving": "Enregistrement…",
  "common.copied": "Copié",
  "common.copy": "Copier",
  "common.insert": "Insérer",
  "common.inserted": "Inséré",
  "common.delete": "Supprimer",
  "common.use": "Utiliser",
  "common.active": "Actif",
  "common.add": "Ajouter",
  "common.show": "Afficher",
  "common.hide": "Masquer",
  "common.optional": "Facultatif",

  "status.checking": "Vérification…",
  "status.available": "Prêt sur cet appareil",
  "status.downloadable": "Modèle non téléchargé",
  "status.downloading": "Téléchargement du modèle",
  "status.unavailable": "Indisponible ici",
  "status.unknown": "Prise en charge inconnue",

  "language.auto": "Suivre le système (détection automatique)",
  "language.search": "Rechercher une langue…",
  "language.noResults": "Aucune langue correspondante",
  "language.systemHint": "Détecté depuis votre navigateur : {language}",

  "error.loadSettings": "Impossible de charger les réglages",
  "error.couldNotSave": "Impossible d'enregistrer",
  "error.ollamaNotDetected": "Ollama non détecté",
  "error.ollamaNoModels": "Ollama fonctionne, mais aucun modèle n'est installé",
  "error.ollamaNoModelsDetail":
    "Lancez `ollama pull llama3.2` (ou un autre modèle) dans un terminal, puis relancez la détection.",
  "error.connectionFailed": "Échec de la connexion",
  "error.vibeCheckFailed": "Échec de la vérification d'ambiance",
  "error.transcreateFailed": "Échec de la transcréation",
  "error.shortcutsBlocked":
    "Chrome a refusé d'ouvrir la page des raccourcis automatiquement. Ouvrez {url} manuellement ou copiez-la.",

  "success.savedTitle": "Réglages enregistrés",
  "success.savedDetail":
    "Le mode sans clé n'a besoin d'aucune clé. Une clé personnalisée ne vit que dans chrome.storage.local et n'est envoyée qu'à votre point de terminaison.",
  "success.connectionTitle": "La connexion fonctionne",
  "success.connectionDetail": "{model} a répondu en {latency} ms : « {reply} »",
  "success.ollamaFound": "Modèles locaux trouvés : {count}",
  "success.ollamaFoundDetail":
    "Choisissez-en un ci-dessous. Ollama s'exécute sur cet ordinateur et ne demande aucune clé d'API.",

  "mode.zero.title": "Sans API (par défaut)",
  "mode.zero.detail":
    "D'abord l'IA intégrée de Chrome sur l'appareil, puis un pont copier/ouvrir l'IA web. Sans clé ni compte.",
  "mode.ollama.title": "Ollama local",
  "mode.ollama.detail":
    "Analyse les modèles installés sur cet ordinateur. Fonctionne en local et sans clé.",
  "mode.custom.title": "Clé d'API personnalisée",
  "mode.custom.detail":
    "N'importe quel point de terminaison compatible OpenAI avec votre propre clé (BYOK).",
  "mode.zero.note":
    "Aucune Base URL ni clé d'API nécessaire. Le modèle intégré et le pont d'IA web s'occupent de tout.",

  "engine.browserAi.title": "IA intégrée de Chrome · sur l'appareil",
  "engine.browserAi.detail":
    "Le modèle s'exécute localement dans Chrome. Rien ne quitte cet ordinateur.",
  "engine.ollama.title": "Ollama · {model}",
  "engine.ollama.detail":
    "S'exécute sur cet ordinateur via localhost. Sans clé ni cloud.",
  "engine.custom.title": "Votre API · {model}",
  "engine.custom.detail":
    "Votre point de terminaison enregistré est utilisé d'abord. Le pont sans clé reste disponible en secours.",
  "engine.custom.detailDownloadable":
    "Votre point de terminaison enregistré est utilisé d'abord. Le modèle Chrome peut encore être téléchargé plus tard.",
  "engine.bridge.title": "Pont d'IA web → {target}",
  "engine.bridge.detailDownloadable":
    "Un super prompt complet est assemblé en local puis ouvert dans l'IA web choisie. Sans clé.",
  "engine.bridge.detail":
    "Le modèle sur l'appareil de Chrome n'est pas encore prêt, le pont est donc le moteur actif. Sans clé.",
  "engine.label.browserAi": "IA intégrée de Chrome",
  "engine.label.ollama": "Ollama",
  "engine.label.custom": "votre API",
  "engine.label.bridge": "pont sans clé",

  "popup.loading": "Chargement…",
  "popup.badge": "v0.1",
  "popup.openSettings": "Ouvrir tous les réglages",
  "popup.help": "Mode d'emploi",
  "popup.readinessZeroKey": "Prêt immédiatement · Sans clé d'API",
  "popup.readinessActive": "Prêt · Votre modèle est actif",
  "popup.statusReady": "Prêt · Aucune clé",
  "popup.statusReadyActive": "Prêt · Votre modèle est actif",
  "popup.statusBridge": "Pont : {target} ▸",
  "popup.statusEngine": "{engine} ▸",
  "popup.engineChromeAi": "Chrome AI",
  "popup.openEngineSettings": "Ouvrir les réglages du moteur",
  "popup.uiToggle": "Changer la langue de l'interface",
  "popup.uiChinese": "中",
  "popup.uiEnglish": "EN",
  "popup.nativeLabel": "Langue maternelle",
  "popup.personaPill": "Persona : {bio}",
  "popup.personaEmpty": "Aucune persona · en ajouter une",
  "popup.personaSave": "Enregistrer",
  "popup.personaCancel": "Annuler",
  "popup.quick.title": "Transcréation rapide",
  "popup.quick.platformAria": "Plateforme cible",
  "popup.quick.placeholder":
    "Écrivez un brouillon dans votre langue maternelle : un clic le transforme en écriture naturelle pour la communauté…",
  "popup.quick.generate": "✨ Générer / Ouvrir le pont {target}",
  "popup.quick.generating": "Transcréation…",
  "popup.quick.bridgeNotice": "Prompt copié — ouverture de {target}…",
  "popup.quick.bridgeClipboard":
    "Prompt prêt. Ouvrez {target} et collez-le ; le presse-papiers est bloqué ici.",
  "popup.quick.result": "Résultat",
  "popup.quick.hint":
    "Astuce : sélectionnez du texte étranger sur Reddit / X pour décoder le ton, ou appuyez sur ⌥⇧T pour le panneau",
  "popup.quick.settings": "Réglages",
  "popup.webAiTitle": "IA web par défaut",
  "popup.customCard": "+ IA web personnalisée",
  "popup.customName": "Nom personnalisé",
  "popup.customUrl": "URL personnalisée (prend en charge {prompt})",
  "popup.customNamePlaceholder": "Mon assistant",
  "popup.customUrlPlaceholder": "https://example.com/chat?q={prompt}",
  "popup.customHint":
    "Placez {prompt} là où le prompt doit apparaître. Sans lui, le brief complet est copié et l'URL simple s'ouvre.",
  "popup.nativeLangLabel": "Langue maternelle par défaut",
  "popup.nativeLangHint": "Les explications et le contexte décodé utilisent cette langue.",
  "popup.personaLabel": "Biographie de la personne créatrice",
  "popup.personaHint":
    "Notes de contexte ou de voix. Servent à rester dans le personnage, jamais à inventer des faits.",
  "popup.personaPlaceholder":
    "Développeur indie à Shanghai qui crée un outil de prise de notes. Préfère un anglais simple et un peu autodérision.",
  "popup.advanced": "Avancé",
  "popup.advancedHint": "(utiliser votre propre modèle ou API)",
  "popup.engineMode": "Mode du moteur",
  "popup.ollamaBaseUrl": "Base URL d'Ollama",
  "popup.ollamaBaseUrlHint": "Généralement http://localhost:11434/v1. Sans clé.",
  "popup.ollamaModel": "Modèle local",
  "popup.ollamaModelHintDetected": "Détecté sur cet ordinateur. Choisissez-en un.",
  "popup.ollamaModelHintEmpty":
    "Détectez les modèles ou saisissez un nom comme llama3.2:latest.",
  "popup.ollamaModelChoose": "Choisir un modèle détecté…",
  "popup.ollamaModelSaved": "{model} (enregistré)",
  "popup.apiBaseUrl": "Base URL",
  "popup.apiBaseUrlHint":
    "N'importe quel point de terminaison compatible OpenAI ; /chat/completions est ajouté.",
  "popup.apiKey": "Clé d'API",
  "popup.apiKeyHint":
    "Stockée uniquement dans chrome.storage.local et envoyée seulement à votre point de terminaison.",
  "popup.apiModel": "Modèle",
  "popup.showKey": "Afficher la clé d'API",
  "popup.hideKey": "Masquer la clé d'API",
  "popup.footerDrawer": "Tiroir",
  "popup.fullSettings": "Tous les réglages →",
  "popup.gotIt": "Compris, masquer",
  "popup.profileMissing":
    "Ajoutez un profil d'API dans les réglages complets pour utiliser une clé personnalisée.",

  "settings.subtitle": "Écrivez comme un natif — sans clé.",
  "settings.headerNoKeyNeeded": "Sans clé",
  "settings.headerLocalNoKey": "Local · sans clé",
  "settings.headerKeyConfigured": "Clé configurée",
  "settings.headerKeyOptional": "Clé facultative",
  "settings.sectionLanguage": "Langue et région",
  "settings.sectionLanguageHint":
    "La langue de l'interface, ainsi que celle de vos brouillons et explications.",
  "settings.uiLanguage": "Langue de l'interface",
  "settings.uiLanguageHint":
    "Automatique suit votre navigateur. Les changements s'appliquent immédiatement quand c'est possible.",
  "settings.nativeLanguage": "Langue maternelle par défaut",
  "settings.nativeLanguageHint":
    "La transcréation cible cette langue. Automatique suit la langue du système.",
  "settings.sectionEngines": "Moteurs d'IA",
  "settings.sectionEnginesHint":
    "Choisissez un moteur principal. Les chemins sans clé restent toujours disponibles en secours.",
  "settings.zero.title": "Pont d'IA web sans clé",
  "settings.zero.detail":
    "Sans compte, sans clé, sans serveur. TransCreate assemble un brief complet puis le copie ou ouvre l'IA web choisie.",
  "settings.zero.recheck": "Revérifier",
  "settings.zero.builtIn": "IA intégrée : {status}",
  "settings.zero.ollama": "Ollama : {status}",
  "settings.zero.ollamaDetected": "détecté ({count} modèles)",
  "settings.zero.ollamaNotDetected": "non détecté",
  "settings.builtIn.title": "IA intégrée de Chrome",
  "settings.builtIn.detail":
    "S'exécute sur l'appareil, dans Chrome. Sans réseau ni clé.",
  "settings.builtIn.download": "Télécharger le modèle sur l'appareil",
  "settings.builtIn.startDownload": "Lancer le téléchargement",
  "settings.builtIn.downloading": "Téléchargement… {percent} %",
  "settings.builtIn.ready": "Modèle prêt",
  "settings.builtIn.failed":
    "Le téléchargement a échoué. Réessayez ou utilisez un autre moteur.",
  "settings.builtIn.unavailable":
    "L'API LanguageModel n'est pas disponible dans ce navigateur.",
  "settings.ollama.title": "Ollama local",
  "settings.ollama.detail":
    "Découvre automatiquement le démon sur cet ordinateur. Fonctionne en local et ne demande jamais de clé.",
  "settings.ollama.baseUrl": "Base URL d'Ollama",
  "settings.ollama.baseUrlHint":
    "Généralement http://localhost:11434/v1. Aucune clé d'API nécessaire.",
  "settings.ollama.model": "Modèle local",
  "settings.ollama.modelDetectedHint":
    "Modèles détectés sur cette machine. Choisissez-en un pour générer.",
  "settings.ollama.modelEmptyHint":
    "Détectez les modèles pour les lister, ou saisissez un nom installé comme llama3.2:latest.",
  "settings.ollama.modelChoose": "Choisir un modèle détecté…",
  "settings.ollama.modelSaved": "{model} (enregistré)",
  "settings.custom.title": "API externe personnalisée",
  "settings.custom.detail":
    "Enregistrez plusieurs profils compatibles OpenAI et passez de l'un à l'autre.",
  "settings.profiles.empty":
    "Aucun profil pour l'instant. Ajoutez votre premier point de terminaison ci-dessous.",
  "settings.profiles.active": "Profil actif",
  "settings.profiles.use": "Utiliser",
  "settings.profiles.name": "Nom du profil",
  "settings.profiles.namePlaceholder": "Passerelle du travail",
  "settings.profiles.baseUrl": "Base URL",
  "settings.profiles.baseUrlHint":
    "N'importe quel point de terminaison compatible OpenAI. /chat/completions est ajouté.",
  "settings.profiles.apiKey": "Clé d'API",
  "settings.profiles.apiKeyHint":
    "Conservée dans chrome.storage.local et envoyée uniquement à ce point de terminaison.",
  "settings.profiles.model": "Nom du modèle",
  "settings.profiles.modelPlaceholder": "gpt-4o-mini",
  "settings.profiles.saveNew": "Enregistrer comme nouveau profil",
  "settings.profiles.saveProfile": "Enregistrer le profil",
  "settings.profiles.editHint": "Modification de « {name} ».",
  "settings.profiles.newHint": "Créer un profil compatible OpenAI.",
  "settings.profiles.testHint":
    "Testez le profil actif avant de compter dessus.",
  "settings.profiles.testActive": "Tester le profil actif",
  "settings.profiles.unnamed": "Profil sans nom",
  "settings.profiles.defaultName": "Profil par défaut",
  "settings.webAi": "IA web par défaut",
  "settings.webAiHint":
    "Le pont sans clé ouvre ce site avec le brief complet.",
  "settings.sectionPersona": "Persona de la personne créatrice et valeurs par défaut",
  "settings.tone": "Ton par défaut",
  "settings.personaBio": "Biographie de la persona",
  "settings.personaHint":
    "Votre parcours, produit ou voix. Garde les variantes dans le personnage et ne sert jamais à inventer des faits.",
  "settings.personaPlaceholder":
    "Développeur indie à Shanghai qui crée un outil de notes pour les chercheurs. Préfère un anglais simple et un peu autodérision.",
  "settings.autoInsert": "Insertion automatique dans l'éditeur",
  "settings.autoInsertHint":
    "Dès que trois variantes sont prêtes, insère la première dans l'éditeur actif.",
  "settings.sectionShortcuts": "Raccourcis et sites pris en charge",
  "settings.shortcut": "Raccourci dans la page",
  "settings.shortcutValue": "⌥⇧T sur Mac · Alt+Shift+T ailleurs",
  "settings.openShortcuts": "Ouvrir les réglages de raccourcis de Chrome",
  "settings.copyUrl": "Copier l'URL",
  "settings.copiedUrl": "URL copiée",
  "settings.shortcutsUrl": "chrome://extensions/shortcuts",
  "settings.supportedSites": "Sites pris en charge",
  "settings.sitesHint":
    "Le tiroir dans la page et la vérification d'ambiance n'apparaissent que sur ces communautés.",
  "settings.footerVersion": "v0.1.0 · MIT · sans clé d'abord",
  "settings.footerPrivacy": "Aucune analyse. Aucun serveur. Aucun compte.",
  "settings.modeLegend": "Moteur principal",

  "tone.casual": "Décontracté",
  "tone.technical": "Technique",
  "tone.storytelling": "Narratif",
  "toneHint.casual": "Naturel et conversationnel",
  "toneHint.technical": "Précis, preuves d'abord",
  "toneHint.storytelling": "Une histoire courte et honnête",

  "platform.reddit.badge": "Mode communauté Reddit · anti-vente forcée activé",
  "platform.reddit.note": "culture 9:1 · pas de voix de lancement",
  "platform.x.badge": "Mode publication X",
  "platform.x.note": "accroche d'abord · pas de détournement de fil",
  "platform.producthunt.badge": "Mode Product Hunt · voix de maker",
  "platform.producthunt.note": "premier commentaire prêt · pas de spam de lancement",
  "platform.generic.badge": "Mode {platform}",
  "platform.generic.note": "écriture native de la communauté",

  "quickStart.title": "Mode d'emploi",
  "quickStart.subtitle": "Trois étapes d'une publication étrangère à une réponse native.",
  "quickStart.hide": "Compris, masquer",
  "quickStart.step1.title": "1 · Ouvrez une communauté cible",
  "quickStart.step1.body":
    "L'extension ne fonctionne que sur Reddit, X et Product Hunt. Ouvrez d'abord l'un d'eux.",
  "quickStart.step2.title": "2 · Décodez l'ambiance",
  "quickStart.step2.body":
    "Sélectionnez une publication ou une réponse étrangère, puis cliquez sur ✨ Lire l'ambiance, ou utilisez la capsule flottante.",
  "quickStart.step3.title": "3 · Écrivez comme un natif",
  "quickStart.step3.body":
    "Appuyez sur le raccourci ou le bouton flottant, collez votre brouillon et obtenez trois variantes natives, ou ouvrez votre IA web.",
  "quickStart.openX": "Ouvrir X",
  "quickStart.openReddit": "Ouvrir Reddit",
  "quickStart.openProductHunt": "Ouvrir Product Hunt",

  "marker.readVibe": "Lire l'ambiance",
  "marker.aria": "Lire l'ambiance du texte {platform} sélectionné",
  "vibe.title": "Vérification d'ambiance",
  "vibe.aria": "Résultat de la vérification d'ambiance",
  "vibe.close": "Fermer la vérification d'ambiance",
  "vibe.failed": "Échec de la vérification d'ambiance",
  "vibe.vibeTemperature": "Ambiance et température",
  "vibe.betweenLines": "Entre les lignes :",
  "vibe.slang": "Argot décodé",
  "vibe.noSlang": "Aucun argot à décoder dans cette publication.",
  "vibe.replyAngles": "Angles de réponse",
  "vibe.clickToUse": "cliquer pour utiliser",
  "vibe.use": "utiliser →",
  "vibe.openDrawer": "Ouvrir le tiroir complet avec ce contexte →",
  "vibe.temperature.heated": "Échauffé",
  "vibe.temperature.warm": "Chaleureux",
  "vibe.temperature.cool": "Froid",
  "vibe.temperature.neutral": "Neutre",

  "drawer.title": "TransCreate",
  "drawer.tuned": "adapté à {platform}",
  "drawer.openSettings": "Ouvrir les réglages",
  "drawer.collapse": "Replier le tiroir",
  "drawer.loadingSettings": "Chargement de vos réglages…",
  "drawer.contextAttached": "Contexte décodé joint",
  "drawer.draftLabel": "Votre brouillon en {language}",
  "drawer.chars": "{count} caractères",
  "drawer.placeholder":
    "Collez ce que vous voulez dire en {language}. Nous gardons l'intention et reconstruisons la forme pour {platform}.",
  "drawer.tone": "Ton",
  "drawer.toneHint": "commutateur segmenté fluide",
  "drawer.generate": "Générer 3 variantes",
  "drawer.generating": "Transcréation pour {platform}…",
  "drawer.buildSuperPrompt": "Créer le super prompt sans clé",
  "drawer.shortcutHint": "⌘/Ctrl + Entrée pour générer · ⌥⇧T pour basculer",
  "drawer.generatingTitle":
    "Lecture de la culture de {platform} et réécriture de trois angles…",
  "drawer.variants": "3 variantes",
  "drawer.angle": "angle {index}",
  "drawer.whatChanged": "Ce qui a changé",
  "drawer.whyItWorks": "Pourquoi ça marche :",
  "drawer.culturalWatch": "⚠ Attention culturelle :",
  "drawer.moreWarnings": "Autres avertissements culturels",
  "drawer.cliches": "Clichés d'IA bloqués ou remplacés",
  "drawer.noCliches": "Aucun cliché d'IA détecté dans ce brouillon.",
  "drawer.noWarning":
    "Aucune mine culturelle précise détectée pour cet angle.",
  "drawer.footerZeroKey": "Sans clé d'abord · clé facultative",
  "drawer.footerToggle": "basculer",
  "drawer.launcherTitle": "Ouvrir TransCreate pour {platform} (Alt+Shift+T)",
  "drawer.launcherAria": "Ouvrir TransCreate pour {platform}",
  "drawer.dialogAria": "TransCreate pour {platform}",
  "drawer.notice.clipboardBlocked":
    "Le presse-papiers est bloqué sur cette page. Sélectionnez le texte et copiez-le à la main.",
  "drawer.notice.inserted": "Inséré dans le champ actif.",
  "drawer.notice.copiedInstead":
    "Aucun champ modifiable n'était actif, la variante a donc été copiée.",
  "drawer.notice.noField":
    "Aucun champ modifiable n'était actif. Copiez la variante à la main.",
  "drawer.notice.bridgePrefilled":
    "{target} a été ouvert avec le prompt prérempli. Le prompt complet est aussi copié.",
  "drawer.notice.bridgeOpened":
    "{target} est ouvert. Le prompt complet est copié : collez-le dans le chat.",
  "drawer.notice.replyLoaded":
    "Angle de réponse chargé dans le brouillon. Modifiez-le avant de publier.",
  "drawer.bridgeReason":
    "Assemblé en local à partir des règles de la plateforme et de la liste noire anti-IA.",
  "drawer.engineFallbackReason":
    "Aucun moteur d'IA n'est encore configuré : ce prompt est prêt pour une IA web.",
  "drawer.bridgeFallbackReason":
    "Le brief d'ambiance est assemblé en local avec les règles de la communauté.",
  "drawer.customFallbackReason":
    "L'URL de l'IA web personnalisée est invalide, ChatGPT a donc été ouvert à la place.",

  "bridge.label": "Pont sans clé",
  "bridge.title": "Super prompt prêt",
  "bridge.assembled": "Assemblé en local · {chars} caractères · aucune clé envoyée",
  "bridge.copied": "✓ Copié",
  "bridge.providerNoPrefill":
    "Le fournisseur ne peut pas préremplir un prompt : le brief complet a été copié pour être collé.",
  "bridge.copyOpen": "Copier et ouvrir {target}",
  "bridge.open": "Ouvrir {target}",
  "bridge.copyOnly": "Copier le prompt seul",
  "bridge.copiedClipboard": "✓ Copié dans le presse-papiers",
  "bridge.settings": "Réglages",

  "webai.custom": "+ IA web personnalisée",
  "webai.customAria": "IA web personnalisée",
  "webai.customNamePlaceholder": "Mon assistant interne",
  "webai.customUrlPlaceholder": "https://example.com/chat?q={prompt}",
  "webai.customHint":
    "Utilisez {prompt} là où la question doit apparaître. Sans lui, le super prompt complet est copié.",
  "webai.customEmptyName": "IA web personnalisée",
};
