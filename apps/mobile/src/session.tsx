import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { ApiError, createApi, isLocale, translate, type Api, type Locale, type Me, type MessageKey } from "@accelsmb/core";
import * as storage from "./storage";

const TOKEN = "accelsmb.token", LOCALE = "accelsmb.locale";
function baseUrl(): string {
  if (Platform.OS === "web") return "";
  const set = process.env.EXPO_PUBLIC_API_URL;
  if (set) return set.replace(/\/$/, "");
  // While developing, the website runs on the same computer that serves the app.
  const host = __DEV__ ? Constants.expoConfig?.hostUri?.split(":")[0] : undefined;
  if (host) return `http://${host}:3000`;
  throw new Error("EXPO_PUBLIC_API_URL is missing from this build");
}

interface Session {
  api: Api; me: Me | null; status: "loading" | "signed-out" | "signed-in" | "offline"; locale: Locale;
  t: (k: MessageKey) => string; setLocale: (l: Locale) => Promise<void>;
  signIn: (phone: string, code: string) => Promise<void>; signOut: () => Promise<void>; retry: () => void;
}
const Context = createContext<Session | null>(null);
export const useSession = () => { const s = useContext(Context); if (!s) throw new Error("SessionProvider is missing"); return s; };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [status, setStatus] = useState<Session["status"]>("loading");
  const [locale, setLocaleState] = useState<Locale>("en");
  const forget = useCallback(async () => { await storage.remove(TOKEN); setMe(null); setStatus("signed-out"); }, []);
  const api = useMemo(() => createApi({ baseUrl: baseUrl(), token: () => storage.read(TOKEN), onUnauthorised: () => void forget() }), [forget]);

  const load = useCallback(async () => {
    setStatus("loading");
    const saved = await storage.read(LOCALE);
    if (isLocale(saved)) setLocaleState(saved);
    if (!(await storage.read(TOKEN))) return setStatus("signed-out");
    try { const m = await api.me(); setMe(m); setLocaleState(m.locale); setStatus("signed-in"); }
    // Being offline must not sign anyone out; a 401 has already been handled above.
    catch (e) { if (!(e instanceof ApiError && e.status === 401)) setStatus("offline"); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);

  const value: Session = {
    api, me, status, locale, retry: () => void load(), t: (k) => translate(locale, k),
    setLocale: async (l) => { if (me) await api.setLocale(l); await storage.write(LOCALE, l); setLocaleState(l); },
    signIn: async (phone, code) => {
      const r = await api.verifyCode(phone, code, "mobile");
      await storage.write(TOKEN, r.token!);
      if (locale !== r.me.locale && (await storage.read(LOCALE))) await api.setLocale(locale); else setLocaleState(r.me.locale);
      setMe(r.me); setStatus("signed-in");
    },
    signOut: async () => { await api.logout().catch(() => {}); await forget(); },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
