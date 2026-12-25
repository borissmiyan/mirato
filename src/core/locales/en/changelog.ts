export default {
    "changelog": "Changelog",
    "changelog_entries": [
        {
            "version": "v2.4.6",
            "title": "Reliable .mrtp Audio Transfer & Backup Center",
            "date": "December 25, 2026",
            "description": "A critical data-safety update: fixed embedded audio tracks disappearing when importing, duplicating, or adding .mrtp presentations on another computer, and introduced a full Backup Center with automatic disaster recovery on startup.",
            "features": [
                "Full audio track preservation across computers: embedded music in .mrtp packages is now reliably preserved during direct import, GraceLib-to-timeline insertion, slide import, sync, and presentation/service duplication",
                "Audio track previews in presentation picker and import modals now accurately display all attached tracks",
                "Automatic disaster recovery on launch: if an app or OS upgrade unexpectedly resets the local database, Mirato automatically restores all services, presentations, and audio tracks from the latest non-empty backup",
                "Backup Center in Settings → Storage: view all local backups (mirato-backup-*.json and legacy snapshots), create snapshots on demand, restore, delete, import from file, copy the backup file to clipboard, and share via the native macOS Share Menu",
                "Empty-backup protection: an empty database can no longer overwrite valid snapshots in backup rotation"
            ]
        },
        {
            "version": "v2.4.5",
            "title": "Onboarding, Interactive Guide, Redesigned Settings & Smart Bible Search",
            "date": "December 19, 2026",
            "description": "A major usability and reliability update: introducing the first-run setup wizard and step-by-step interactive guide, completely redesigned Settings, a refreshed hymn picker modal, and universal smart Bible search on both desktop and mobile remote.",
            "features": [
                "First-run setup wizard (onboarding): pick your language, Bible translations, and only the hymnals you need — hymnal packs now download from the catalog while previously installed hymnals are safely preserved",
                "Interactive step-by-step guide (tutorial): walkthrough hints right inside the interface covering workspace modes, Bible search, hymn themes, timeline, slide editor, countdown timer, projector output, and backing tracks (replay anytime in Settings → About)",
                "Completely redesigned Settings: clear grouped sections (App, Library, Live & Screens, System), instant settings search, and dedicated tabs for Bible Translations, Hymns & Audio, Storage & Maintenance, and Credits & Sources",
                "Refreshed hymn picker modal & themes: instant hymnal search, more reliable backing track (minus/plus) detection, 1-click theme selection right from the Hymns toolbar, and smoother preview",
                "Smart Bible search on desktop & mobile remote: handles wrong keyboard layout (QWERTY ↔ Russian), letter variants, Roman numerals (I–IV), flexible punctuation (John 3.16, Joh 3,16, 1jn316, ranges, semicolon lists), natural phrasing, and word-stem matching",
                "More reliable mobile remote: switching tabs and choosing a parallel translation from your phone now sync cleanly to the projector, pending queries recover cleanly if Wi-Fi drops, and the keyboard stays open while typing",
                "Independent live broadcast & cleaner output: browse other sections without interrupting what is live, navigate live slides in the background (Cmd/Ctrl + Arrows), and the macOS menu bar stays hidden on the projector display",
                "Better PowerPoint import & projector fonts: backgrounds, gradients, tables, shapes, and text styling import more faithfully, and fonts load reliably across projector and stage windows",
                "Lighter & 100% offline-ready: smaller app footprint, faster loading, full offline operation with no required internet assets, and improved stability during long services"
            ]
        },
        {
            "version": "v2.4.4",
            "title": "Instant Hymn Search & Smoother Timeline",
            "date": "November 28, 2026",
            "description": "A speed and smoothness update: searching all hymnals is now near-instant, freezes during slide editing are gone, and backing track pack recognition is more reliable.",
            "features": [
                "Instant startup and hymn search: the search index across thousands of hymns is saved locally and opens in a fraction of a second",
                "Smoother editor and timeline: removed background stalls while editing slides, creating presentations, and browsing audio tracks",
                "Steady hymn picker: the hymn list no longer disappears when switching themes or syncing hymnals in the background",
                "Better backing track detection: minus and plus pack buttons now show reliably for every hymnal, including on Apple Silicon Macs"
            ]
        },
        {
            "version": "v2.4.3",
            "title": "Instant Projector, Hymnals & Presentation Export",
            "date": "November 25, 2026",
            "description": "A big update for smooth, stress-free services: the projector opens immediately without delay, popular hymnals with backing tracks are now included, presentations can be saved to PowerPoint or PDF, and the launch screen has a fresh new look.",
            "features": [
                "Instant projector startup: the audience screen now opens right away, without the 5-second wait the first time you go live",
                "Save presentations in more formats: export your slides not only for Mirato, but also as PowerPoint, PDF, or LibreOffice files via File → Export or by right-clicking the Export button",
                "More hymnals & backing tracks: added popular hymnals, the option to hide hymnals you don't use in Settings, fresh themes, and accompaniment audio with speed and volume controls",
                "Smoother hymns & nested presentations: pressing Enter immediately shows the first slide on the projector, the tile accurately shows the current slide number and live badge, and switching slides feels smooth and predictable",
                "Dual-translation Bible without flashing: slides with two Bible translations now show both translations together right away",
                "Live speed & volume controls: adjust music or video playback speed and volume during the service without interrupting the screen",
                "New Mirato launch screen: a fresh, smooth animated startup with friendly loading messages"
            ]
        },
        {
            "version": "v2.3.0",
            "title": "New Mirato Name, Redesigned Media Pool & Easier Text Editing",
            "date": "October 18, 2026",
            "description": "A major update introducing the new Mirato name with automatic transfer of all your presentations and settings, a completely redesigned Media Pool, and much smoother text editing on slides.",
            "features": [
                "New Mirato name & automatic transfer: all your existing presentations, Bibles, settings, and files carry over automatically on first launch",
                "Completely redesigned Media Pool: browse images, videos, and audio as a grid, list, or folder tree, with quick preview for any file",
                "Easier text editing on slides: text boxes now automatically fit your text, and moving or resizing text with the mouse feels smooth and accurate",
                "Better PowerPoint import: opening PowerPoint files now keeps text colors, styles, and outlines much more faithfully",
                "Organize your presentations: star important presentations as favorites, group them with tags, and find what you need faster",
                "Refreshed look & feel: cleaner buttons, switches, and windows throughout the app"
            ]
        },
        {
            "version": "v2.2.6",
            "title": "Major Speed-Up, Storage Optimization & Smart Fonts",
            "date": "September 18, 2026",
            "description": "A major performance and reliability update: the app opens faster, eliminates freezes when opening presentations, and automatically handles and installs custom fonts on Windows and macOS.",
            "features": [
                "Smart fonts: custom fonts from presentations are now instantly applied across all screens (including projector) and automatically installed to the OS without admin rights",
                "Instant presentation opening: zero-lag transition to presentation mode with smooth local media playback",
                "Hardware audio compression: background audio tracks are automatically saved in compact format with zero loss in sound quality, saving space",
                "Lightning-fast media trimming: video and audio trimming now executes in 0.1s natively and completely offline",
                "Smooth Bible search: high-frequency search results are now rendered progressively without freezing the UI",
                "Reduced RAM usage: optimized slide history snapshot memory and LRU image cache for rock-solid stability during long worship sessions",
                "Quick cache cleaner: convenient 1-click button in Data Settings to clean temporary app files and cache"
            ]
        },
        {
            "version": "v2.2.5",
            "title": "Remote Controller Bible Support",
            "date": "July 10, 2026",
            "description": "Added Bible support for the remote controller.",
            "features": [
                "Remote controller now supports Bible presentation"
            ]
        },
        {
            "version": "v2.2.4",
            "title": "German Language Support",
            "date": "June 15, 2026",
            "description": "Maintenance update adding German language support.",
            "features": [
                "Added support of german language"
            ]
        },
        {
            "version": "v2.2.3",
            "title": "Remote Controller & Canvas Shortcuts",
            "date": "June 12, 2026",
            "description": "Maintenance update introducing scene screens, remote controller loading fixes, and slide editor keyboard improvements.",
            "features": [
                "Added a new Scene Screen type for versatile displays",
                "Fixed remote controller initialization to display the active slide immediately on load",
                "Small bugs fixes"
            ]
        },
        {
            "version": "v2.2.2",
            "title": "Stability & Performance",
            "date": "April 22, 2026",
            "description": "Critical maintenance update introducing Screen Wake Lock and nested presentation refinements.",
            "features": [
                "Implemented Screen Wake Lock to prevent sleep mode during live presentations",
                "Prevented redundant (Snapshot) duplicates for service presentations",
                "Added safety check to prevent recursive presentation nesting",
                "Overall stability improvements and minor bug fixes"
            ]
        },
        {
            "version": "v2.2.1",
            "title": "Remote Controlling",
            "date": "April 12, 2026",
            "description": "Maintenance update focusing on interface stability and keyboard control refinements.",
            "features": [
                "Fixed inconsistent spacebar behavior for media playback",
                "Added audio toggle support for the spacebar shortcut",
                "Improved global keyboard event handling stability",
                "Minor UI refinements and bug fixes"
            ]
        },
        {
            "version": "v2.2.0",
            "title": "Remote Controlling",
            "date": "April 10, 2026",
            "description": "Control your presentations from anywhere with seamless mobile remote and unified Wi-Fi connectivity.",
            "features": [
                "Remote controlling through mobile phone",
                "Unified Wi-Fi connection for instant pairing",
                "Real-time slide preview on mobile device",
                "Touch-optimized navigation controls",
                "Remote Bible verse selection and projection",
                "Live media playback controls from phone",
                "Override controls (Blackout, Whiteout, Logo) on mobile"
            ]
        },
        {
            "version": "v2.1.0",
            "title": "Professional Designer",
            "date": "April 9, 2026",
            "description": "Dynamic workspace updates with specialized slide support and professional design controls.",
            "features": [
                "Slide Design Studio with pixel-perfect layer management",
                "Specialized support for Video, Bible, and Timer slides",
                "Live Media Command toolbar for effortless video projection",
                "Smart .ektp format with automatic asset bundling",
                "Flexible Audio Timeline for rearranging clips directly",
                "Premium animations for smooth timeline interactions",
                "Redesigned Creative Toolbar for faster asset creation",
                "Unified Override Dashboard for Logos and screen states",
                "Bible Viewport Interaction Guard to prevent accidental zooming",
                "Intelligent Canvas Recovery for automatic workspace reset"
            ]
        },
        {
            "version": "v2.0.0",
            "title": "Presentation Engine",
            "date": "February 28, 2026",
            "description": "Major update introducing the comprehensive Presentation Mode and the production-grade canvas engine.",
            "features": [
                "Full-featured 'Presentation' workspace for service management",
                "Advanced Timeline with support for nested presentations and stacks",
                "Layered Canvas Engine with rich text, media layers, and Z-index control",
                "Integrated Audio Ecosystem with crossfading and overlap detection",
                "Service Workflow system with Master Presentation support",
                "Professional PPTX Import and native EKT/EKTP file handling",
                "Studio Grade UI/UX with expanded design panel and integrated fonts"
            ]
        },
        {
            "version": "v1.0.0",
            "title": "Bible Reimagine",
            "date": "February 16, 2026",
            "description": "Initial release of the reimagined Bible reading and presentation experience.",
            "features": [
                "Premium glassmorphic UI/UX system",
                "Unified search for books, chapters, and keywords",
                "Advanced translation switching (Double/Triple click shortcuts)",
                "Translation Picker with language-based grouping",
                "Search highlighting across the entire application",
                "Multi-translation parallel display support",
                "Superscript reference formatting",
                "Customizable appearance with amber, rose, blue, and stone themes",
                "Selections history for quick navigation",
                "Bible Manager for MyBible and Zefania modules"
            ]
        },
        {
            "version": "v0.9.5",
            "title": "Design Infrastructure",
            "date": "February 10, 2026",
            "description": "Major structural updates to the customization engine and preview scaling.",
            "features": [
                "New Design Studio with Live Preview",
                "Advanced Background Picker with unsplash integration",
                "Adaptive font scaling for all screen sizes",
                "Reference styling presets and fine-tuning"
            ]
        }
    ]
};
