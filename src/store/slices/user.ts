import type { UserProfile } from "@/types";
import type { SliceCreator, UserPreferences, UserSlice } from "../types";

export const userInitial = () => ({
  user: { status: "member", name: "Arjun", phone: "98480 12345" } as UserProfile,
  favourites: ["caramel-popcorn"] as string[],
  preferences: { alertSound: true, alertVibration: true, vegOnly: false } as UserPreferences,
  knownMembers: { "9848012345": "Arjun" } as Record<string, string>,
});

export const createUserSlice: SliceCreator<UserSlice> = (set, get) => ({
  ...userInitial(),

  signIn: (name, phone) => {
    set({ user: { status: "member", name: name.trim() || null, phone: phone.trim() || null } });
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (digits.length === 10 && name.trim()) {
      set((s) => ({ knownMembers: { ...s.knownMembers, [digits]: name.trim() } }));
    }
  },

  signOut: () => set({ user: { status: "guest", name: null, phone: null } }),

  toggleFavourite: (productId) => {
    const isFav = get().favourites.includes(productId);
    set((s) => ({
      favourites: isFav ? s.favourites.filter((id) => id !== productId) : [...s.favourites, productId],
    }));
    return !isFav;
  },

  setPreference: (key, value) => set((s) => ({ preferences: { ...s.preferences, [key]: value } })),
});
