import { randomUUID } from 'node:crypto';

export const newId = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;
export const nowIso = () => new Date().toISOString();
