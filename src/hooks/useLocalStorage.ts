/**
 * @fileoverview LocalStorage wrapper hook with SSR support.
 * Provides a useState-like API for persisting state to localStorage
 * with automatic JSON serialization and error handling.
 */

import { useState, useCallback, useEffect } from 'react';

/** Tells the other components of the page that a stored value changed */
const CHANGE_EVENT = 'focusly:local-storage';

interface StoredChange {
    key: string;
    value: unknown;
}

function readStored<T>(key: string, initialValue: T): T {
    if (typeof window === 'undefined') return initialValue;
    try {
        const item = window.localStorage.getItem(key);
        return item ? JSON.parse(item) : initialValue;
    } catch (error) {
        console.log(error);
        return initialValue;
    }
}

/**
 * Hook for persisting state to localStorage.
 * Provides a useState-like API with automatic persistence.
 * Every component using the same key gets the change, in the other tabs as well.
 * Handles SSR by checking for window availability.
 *
 * @template T - Type of the stored value
 * @param {string} key - LocalStorage key for the value
 * @param {T} initialValue - Default value if key doesn't exist
 * @returns {[T, (value: T | ((val: T) => T)) => void]} Tuple of current value and setter function
 *
 * @example
 * // Simple value storage
 * const [theme, setTheme] = useLocalStorage('theme', 'dark');
 *
 * // Object storage
 * const [settings, setSettings] = useLocalStorage('settings', {
 *   notifications: true,
 *   sound: false
 * });
 *
 * // Update with function
 * setSettings(prev => ({ ...prev, sound: true }));
 *
 * // Array storage
 * const [tasks, setTasks] = useLocalStorage<Task[]>('tasks', []);
 * setTasks(prev => [...prev, newTask]);
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
    const [storedValue, setStoredValue] = useState<T>(() => readStored(key, initialValue));

    useEffect(() => {
        const handleChange = (event: Event) => {
            const change = (event as CustomEvent<StoredChange>).detail;
            if (change.key === key) setStoredValue(change.value as T);
        };
        const handleOtherTab = (event: StorageEvent) => {
            if (event.key === key) setStoredValue(readStored(key, initialValue));
        };
        window.addEventListener(CHANGE_EVENT, handleChange);
        window.addEventListener('storage', handleOtherTab);
        return () => {
            window.removeEventListener(CHANGE_EVENT, handleChange);
            window.removeEventListener('storage', handleOtherTab);
        };
    }, [key, initialValue]);

    const setValue = useCallback((value: T | ((val: T) => T)) => {
        const next = value instanceof Function ? value(readStored(key, initialValue)) : value;
        try {
            window.localStorage.setItem(key, JSON.stringify(next));
        } catch (error) {
            console.log(error);
        }
        window.dispatchEvent(
            new CustomEvent<StoredChange>(CHANGE_EVENT, { detail: { key, value: next } }),
        );
    }, [key, initialValue]);

    return [storedValue, setValue] as const;
}
