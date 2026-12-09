import { Monitor, Moon, Sun } from 'lucide-react';
import { type Theme, useTheme } from '@/lib/theme';
import { Button } from './ui/button';

const NEXT: Record<Theme, Theme> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

const LABELS: Record<Theme, string> = {
  system: 'Theme: system',
  light: 'Theme: light',
  dark: 'Theme: dark',
};

export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(NEXT[theme])}
      aria-label={`${LABELS[theme]}. Switch to ${NEXT[theme]}.`}
      title={LABELS[theme]}
    >
      <Icon aria-hidden />
    </Button>
  );
}
