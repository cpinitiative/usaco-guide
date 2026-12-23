import * as React from 'react';
import { useEffect, useLayoutEffect, useState } from 'react';
import useIsPrinting from '../hooks/useIsPrinting';
import { DarkModeContext } from './DarkModeContext';
import { useThemeSetting } from './UserDataContext/properties/simpleProperties';
import { useIsUserDataLoaded } from './UserDataContext/UserDataContext';

export function DarkModeProvider({ children }) {
  const theme = useThemeSetting();
  const isLoaded = useIsUserDataLoaded();
  const [isClient, setIsClient] = useState(false);

  const [darkMode, setDarkMode] = React.useReducer((prev, next) => {
    if (prev !== next && isClient) {
      // Only modify DOM on client
      if (next) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      document.documentElement.classList.add('transitioning-color-scheme');
      setTimeout(
        () =>
          document.documentElement.classList.remove(
            'transitioning-color-scheme'
          ),
        0
      );
    }
    return next;
  }, false);

  useEffect(() => {
    setIsClient(true);

    // Check if dark class was already set (from SSR or previous state)
    const hasDarkClass = document.documentElement.classList.contains('dark');

    if (!isLoaded) {
      setDarkMode(hasDarkClass);
      return;
    }

    if (theme === 'system') {
      if (!window.matchMedia) {
        setDarkMode(false);
        return;
      }

      const query = window.matchMedia('(prefers-color-scheme: dark)');

      setDarkMode(query.matches);

      const onChange = e => setDarkMode(e.matches);
      // some browsers don't support addEventListener
      if (query.addEventListener) {
        query.addEventListener('change', onChange);
        return () => query.removeEventListener('change', onChange);
      }
    } else {
      if (theme === 'light') setDarkMode(false);
      else if (theme === 'dark') setDarkMode(true);
      else throw new Error('Unknown theme ' + theme);
    }
  }, [theme, isLoaded]);

  // Always print in light mode
  const isPrinting = useIsPrinting();
  useLayoutEffect(() => {
    if (!isPrinting) return;
    const { classList } = document.documentElement;
    const wasDark = classList.contains('dark');
    classList.remove('dark');
    return () => {
      classList.toggle('dark', wasDark);
    };
  }, [isPrinting]);

  return (
    <DarkModeContext.Provider value={darkMode && !isPrinting}>
      {children}
    </DarkModeContext.Provider>
  );
}
