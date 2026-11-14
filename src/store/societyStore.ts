import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface SocietyState {
  /**
   * The society the admin is working in, sent as X-Society-Id.
   * Stored as a UI preference only: it is re-checked against /users/me on sign-in and the
   * backend rejects any society the user cannot access (403 SOCIETY_ACCESS_DENIED / 404).
   */
  societyId: string | null
  societyName: string | null
  selectSociety: (id: string, name: string) => void
  clearSociety: () => void
}

export const useSocietyStore = create<SocietyState>()(
  persist(
    (set) => ({
      societyId: null,
      societyName: null,
      selectSociety: (societyId, societyName) => set({ societyId, societyName }),
      clearSociety: () => set({ societyId: null, societyName: null }),
    }),
    {
      name: 'mg-society',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
