export type OnboardingStep = 'language' | 'bibles' | 'hymnals' | 'installing' | 'complete';

export interface InstallQueueItem {
    id: string;
    kind: 'bible' | 'hymnal';
    name: string;
    sizeBytes: number;
    status: 'pending' | 'downloading' | 'queued' | 'importing' | 'done' | 'error';
    percent: number;
    error?: string;
}
