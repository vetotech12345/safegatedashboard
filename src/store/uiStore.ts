import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type ThemePreference = 'light' | 'dark' | 'system'

interface UiState {
  theme: ThemePreference
  sidebarCollapsed: boolean
  mobileNavOpen: boolean
  compactTables: boolean
  setTheme: (theme: ThemePreference) => void
  toggleSidebar: () => void
  setMobileNavOpen: (open: boolean) => void
  setCompactTables: (compact: boolean) => void
}

/** Local UI preferences only (no business data). */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'system',
      sidebarCollapsed: false,
      mobileNavOpen: false,
      compactTables: false,
      setTheme: (theme) => {
        try {
          localStorage.setItem('mg-theme', theme)
        } catch {
          // storage unavailable: preference lasts for this page only
        }
        set({ theme })
      },
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setCompactTables: (compactTables) => set({ compactTables }),
    }),
    {
      name: 'mg-ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ theme: s.theme, sidebarCollapsed: s.sidebarCollapsed, compactTables: s.compactTables }),
    },
  ),
)
