import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'labstead-theme';
const THEME_EVENT = 'labstead:theme-change';

function readInitialTheme(): Theme {
    if (typeof window === 'undefined') {
        return 'dark';
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'light' ? 'light' : 'dark';
}

function applyTheme(theme: Theme) {
    if (typeof document === 'undefined') {
        return;
    }
    document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function useTheme() {
    const [theme, setThemeState] = useState<Theme>(readInitialTheme);

    useEffect(() => {
        applyTheme(theme);
    }, [theme]);

    useEffect(() => {
        const handleChange = (event: Event) => {
            const next = (event as CustomEvent<Theme>).detail;
            if (next === 'light' || next === 'dark') {
                setThemeState(next);
            }
        };
        window.addEventListener(THEME_EVENT, handleChange);
        return () => window.removeEventListener(THEME_EVENT, handleChange);
    }, []);

    const setTheme = useCallback((next: Theme) => {
        setThemeState(next);
        applyTheme(next);
        window.localStorage.setItem(STORAGE_KEY, next);
        window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: next }));
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [setTheme, theme]);

    return { theme, setTheme, toggleTheme };
}
