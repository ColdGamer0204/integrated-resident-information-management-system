import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './api';

/** Loads `path` from the server. Keeps the previous data while reloading so tables don't flash. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(!!path);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    api<T>(path)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: ApiError) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload, setData };
}

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * Form state + server-side validation errors (FR-016). `submit` shows field errors from the server
 * and only resolves with a result when the save succeeded (NFR-007).
 */
export function useForm<V extends Record<string, unknown>>(initial: V) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof V>(key: K) => (value: V[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key as string]: '' }));
    setFormError(null); // the old "please correct…" banner no longer applies once the user edits
  };

  async function submit<R>(action: () => Promise<R>): Promise<R | null> {
    setSubmitting(true);
    setFormError(null);
    setErrors({});
    try {
      return await action();
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields ?? {});
      setFormError(err.message);
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  return { values, setValues, set, errors, formError, submitting, submit };
}

/** '' → null, otherwise a number (for optional numeric inputs). */
export const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
