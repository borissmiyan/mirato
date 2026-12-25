# D-17: Presentation Clone Single Source of Truth & Relational AudioScope Harness Gate

> **Date:** 2026-12-25  
> **Status:** Accepted  
> **Scope:** `src/features/presenter/**`, `scripts/verify-presentation-invariants.mjs`, `scripts/harness-run.mjs`

---

## Context & Problem

При экспорте презентации со встроенной музыкой в формат `.mrtp` (`EktpService.pack`) и последующем импорте на другом компьютере (`EktpService.unpack`) на таймлайне (`AudioTrack`) не отображалось ни одной аудиодорожки.

Корневая причина — отсутствие единой точки клонирования презентаций и переноса реляционной таблицы `db.audioScopes`:
1. `importPresentationPackage` (`presentationManagementUtils.ts`) после `EktpService.unpack()` клонировал презентацию под новым ID (`imported-...`) через сырой `db.presentationFiles.add(...)`, не перенося `db.audioScopes`; при открытии `migratePresentationAudioScopes` находил `scope.id` (привязанный к распакованной копии), пропускал добавление и затирал `pres.audioScopes = undefined`.
2. `addPresentationToTimeline`, `syncNestedPresentation`, `selectAndImportSlides` и `importSlidesToService` перегенерировали `slide.id` без переноса и перемапливания `db.audioScopes`.
3. Экраны дублирования (`PresentationContextMenu`, `ServiceContextMenu`, `LibraryContextMenu`, `PresentationPickerContextMenu`, `useLibraryInteraction`) делали сырой `db.presentationFiles.add(clone)` без копирования `db.audioScopes`.
4. Модалки предпросмотра (`PresentationPickerModal`, `PresentationImportModal`) и `AudioScopeBlock` (`hasNextScope`) читали устаревшее поле `slide.audioScopes` вместо реляционной `db.audioScopes`.

---

## Decision

1. **Единый сервис клонирования:** Ввести `src/features/presenter/services/presentationCloneService.ts` (`clonePresentationWithAudio`, `cloneAudioScopesForPresentation`, `deleteAudioScopesForPresentation`) и перевести на него все операции импорта, снапшотирования, синхронизации и дублирования презентаций.
2. **Устойчивость миграции и упаковки:** В `EktpService.pack` использовать fallback на `presentation.audioScopes` при пустой выборке `db.audioScopes`; в `navigationMigration.ts` при коллизии `scope.id` с другой презентацией (`existing.presentationId !== id`) выдавать новый UUID вместо отбрасывания дорожки.
3. **Детерминированный Harness Hard Gate:** Ввести `scripts/verify-presentation-invariants.mjs` (`npm run check:presentations`), подключённый в `scripts/harness-run.mjs` (pre-commit + CI Quality Gate), который проверяет:
   - запрет сырых `db.presentationFiles.add`/`put` вне строгого allowlist;
   - запрет чтения `.audioScopes` в UI-компонентах в обход `db.audioScopes`;
   - запрет перегенерации `slide.id` при копировании презентаций без вызова `cloneAudioScopesForPresentation` / `clonePresentationWithAudio`;
   - наличие герметичного cross-machine round-trip теста `src/features/presenter/services/mrtpAudioRoundTrip.test.ts`.

---

## Consequences

- Любая попытка создать новый экран, модалку или меню с клонированием презентации в обход `presentationCloneService.ts` немедленно блокируется pre-commit хуком и CI.
- Импортированные `.mrtp` презентации на другом компьютере сохраняют все аудиодорожки и воспроизводимые медиа-блобы во всех сценариях (прямой импорт, GraceLib → таймлайн, импорт слайдов, дублирование).
