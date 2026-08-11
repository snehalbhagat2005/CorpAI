import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user:  null,

      setToken: (token) => set({ token }),

      setUser: (user) => set({ user }),

      setAuth: (token, user) => set({ token, user }),

      logout: () => set({ token: null, user: null }),

      isLoggedIn: () => !!get().token && !!get().user,

      isAdmin:          () => get().user?.role === 'admin',
      isManager:        () => ['admin', 'manager'].includes(get().user?.role),
      isManagerOrAbove: () => ['admin', 'manager'].includes(get().user?.role),
    }),
    {
      name: 'corpai-auth',
      partialize: (state) => ({ token: state.token, user: state.user }),
    }
  )
)
