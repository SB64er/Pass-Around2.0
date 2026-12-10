// Testumgebung: saubere Speicher vor jedem Test.
import { beforeEach } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
