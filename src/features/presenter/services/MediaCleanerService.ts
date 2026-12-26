import { db } from '@/core/db';
import type {
  ICanvasItem,
  ICanvasSlide,
  IMediaItem,
  ISlide,
  IStyleLayer,
  ITimerSettings,
  ITimerSlide,
  IVideoSlide,
} from '@/core/types';

function addMediaRef(value: string | undefined, ids: Set<string>, paths: Set<string>) {
  if (!value) return;
  if (value.startsWith('data:') || value.startsWith('blob:') || value.startsWith('http://') || value.startsWith('https://')) {
    return;
  }
  ids.add(value);
  paths.add(value);
}

function collectFromLayers(layers: IStyleLayer[] | undefined, ids: Set<string>, paths: Set<string>) {
  if (!Array.isArray(layers)) return;
  for (const raw of layers) {
    if (!raw || typeof raw !== 'object') continue;
    const layer = raw as IStyleLayer & { mediaId?: string; path?: string };
    if (layer.mediaId) ids.add(layer.mediaId);
    if (layer.path) paths.add(layer.path);
    if (layer.image?.id) ids.add(layer.image.id);
    addMediaRef(layer.image?.url, ids, paths);
    if (layer.video?.id) ids.add(layer.video.id);
    addMediaRef(layer.video?.url, ids, paths);
  }
}

function collectFromCanvasItems(items: ICanvasItem[] | undefined, ids: Set<string>, paths: Set<string>) {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    if (!item) continue;
    collectFromLayers(item.fills, ids, paths);
    collectFromLayers(item.strokes, ids, paths);
    if (item.image?.id) ids.add(item.image.id);
    addMediaRef(item.image?.url, ids, paths);
    if (item.video?.id) ids.add(item.video.id);
    addMediaRef(item.video?.url, ids, paths);
    collectFromLayers(item.text?.textFills, ids, paths);
    collectFromLayers(item.text?.textStrokes, ids, paths);
  }
}

function collectFromTimer(timer: Partial<ITimerSettings & ITimerSlide> | undefined, ids: Set<string>, paths: Set<string>) {
  if (!timer) return;
  collectFromLayers(timer.themeFill, ids, paths);
  if (timer.customFills) {
    for (const fills of Object.values(timer.customFills)) {
      collectFromLayers(fills, ids, paths);
    }
  }
  if (Array.isArray(timer.playlist)) {
    for (const trackId of timer.playlist) {
      addMediaRef(trackId, ids, paths);
    }
  }
  if (Array.isArray(timer.triggers)) {
    for (const trigger of timer.triggers) {
      if (!Array.isArray(trigger.actions)) continue;
      for (const action of trigger.actions) {
        if ('payload' in action && action.payload && typeof action.payload === 'object') {
          const payload = action.payload as { soundId?: string; mediaId?: string; background?: IStyleLayer[] };
          if (payload.soundId) addMediaRef(payload.soundId, ids, paths);
          if (payload.mediaId) addMediaRef(payload.mediaId, ids, paths);
          if (payload.background) collectFromLayers(payload.background, ids, paths);
        }
      }
    }
  }
}

export class MediaCleanerService {
  /**
   * Scans all presentations, templates, hymn themes, logos, backgrounds, and relational
   * db.audioScopes to find mediaPool items that are not referenced anywhere.
   */
  static async scanOrphans(): Promise<{ orphans: IMediaItem[]; orphanBytes: number }> {
    const referencedIds = new Set<string>();
    const referencedPaths = new Set<string>();

    const collectFromSlide = (slide: ISlide) => {
      if (!slide) return;

      if ('backgroundOverride' in slide && slide.backgroundOverride) {
        collectFromLayers(slide.backgroundOverride, referencedIds, referencedPaths);
      }

      if ('audio' in slide && slide.audio?.path) {
        addMediaRef(slide.audio.path, referencedIds, referencedPaths);
      }

      if (slide.type === 'normal') {
        const cs = slide as ICanvasSlide & { videoSettings?: { mediaId?: string } };
        collectFromCanvasItems(cs.content?.canvasItems, referencedIds, referencedPaths);
        collectFromTimer(cs.timerSettings, referencedIds, referencedPaths);
        if (cs.videoSettings?.mediaId) {
          addMediaRef(cs.videoSettings.mediaId, referencedIds, referencedPaths);
        }
      } else if (slide.type === 'video') {
        const vs = slide as IVideoSlide;
        if (vs.videoSettings?.mediaId) {
          addMediaRef(vs.videoSettings.mediaId, referencedIds, referencedPaths);
        }
      } else if (slide.type === 'timer') {
        collectFromTimer(slide as ITimerSlide, referencedIds, referencedPaths);
      }
    };

    try {
      // 1. Presentations
      if (typeof db.presentationFiles?.toArray === 'function') {
        const presFiles = await db.presentationFiles.toArray();
        for (const pres of presFiles) {
          if (Array.isArray(pres.slides)) {
            for (const slide of pres.slides) {
              collectFromSlide(slide);
            }
          }
        }
      }

      // 2. Relational audioScopes (Single Source of Truth for presentation audio tracks)
      if (typeof db.audioScopes?.toArray === 'function') {
        const audioScopes = await db.audioScopes.toArray();
        for (const scope of audioScopes) {
          if (scope.fileId) addMediaRef(scope.fileId, referencedIds, referencedPaths);
        }
      }

      // 3. Templates (background, top-level canvasItems, and templateSlides)
      if (typeof db.templates?.toArray === 'function') {
        const templates = await db.templates.toArray();
        for (const tpl of templates) {
          collectFromLayers(tpl.background, referencedIds, referencedPaths);
          collectFromCanvasItems(tpl.canvasItems, referencedIds, referencedPaths);
          if (Array.isArray(tpl.templateSlides)) {
            for (const sub of tpl.templateSlides) {
              collectFromLayers(sub.backgroundOverride, referencedIds, referencedPaths);
              collectFromCanvasItems(sub.canvasItems, referencedIds, referencedPaths);
            }
          }
        }
      }

      // 4. Hymn themes
      if (typeof db.hymnThemes?.toArray === 'function') {
        const hymnThemes = await db.hymnThemes.toArray();
        for (const theme of hymnThemes) {
          collectFromLayers(theme.background, referencedIds, referencedPaths);
        }
      }

      // 5. Logos
      if (typeof db.logos?.toArray === 'function') {
        const logos = await db.logos.toArray();
        for (const logo of logos) {
          if (logo.id) referencedIds.add(logo.id);
        }
      }

      // 6. Registered backgrounds
      if (typeof db.backgrounds?.toArray === 'function') {
        const backgrounds = await db.backgrounds.toArray();
        for (const bg of backgrounds) {
          if (bg.id) referencedIds.add(bg.id);
        }
      }
    } catch (err) {
      console.error('[MediaCleanerService] Aborting orphan scan due to DB read failure:', err);
      throw err;
    }

    const allPoolItems = await db.mediaPool.toArray();
    const orphans: IMediaItem[] = [];
    let orphanBytes = 0;

    for (const item of allPoolItems) {
      const isIdReferenced = referencedIds.has(item.id);
      const isPathReferenced = Boolean(item.path && referencedPaths.has(item.path));

      if (!isIdReferenced && !isPathReferenced) {
        orphans.push(item);
        if (item.fileSize) {
          orphanBytes += item.fileSize;
        } else if (item.data) {
          orphanBytes += item.data.size;
        }
      }
    }

    return { orphans, orphanBytes };
  }

  /**
   * Deletes orphan items by their IDs.
   */
  static async deleteOrphans(orphanIds: string[]): Promise<number> {
    if (!orphanIds || orphanIds.length === 0) return 0;
    await db.mediaPool.where('id').anyOf(orphanIds).delete();
    return orphanIds.length;
  }
}
