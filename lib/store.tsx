"use client";

// The signed-in user's wells. They are loaded from Supabase when the user
// signs in, and every change is saved back.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { parseLas, type ParsedLas } from "./las";
import { MATRIX, type Matrix } from "./lithology";
import { DEFAULT_SCALES, type Scale, type ScaleKey, type Scales } from "./scales";
import { createClient } from "./supabase/client";
import { supabaseConfigured } from "./supabase/config";
import { pickShale } from "./picks";
import { type Params, type VshSource, type Well, type Zone } from "./well";
import { listWells, removeWell, saveWell, saveZones } from "./wells-db";

export const SAMPLE_FILES = [
  "falcon-1-clear-pay.las",
  "falcon-2-water.las",
  "falcon-3-shale.las",
  "falcon-4-two-formations.las",
  "falcon-5-nulls-washout.las",
  "falcon-6-carbonate-evaporite.las",
  "falcon-7-sand-over-limestone.las",
  "falcon-8-gas-oil-water.las",
  "falcon-9-spectral-gamma.las",
];

export const BAD_TEST_FILES = [
  "test-missing-nphi.las",
  "test-wrapped.las",
  "test-not-really-las.las",
];

// How long to wait after the last change before saving it.
const SAVE_DELAY_MS = 700;

export type NewWell = { parsed: ParsedLas; fileName: string; text: string };

type WellsStore = {
  wells: Well[];
  status: "loading" | "ready" | "error";
  email: string | null; // the signed-in user's email
  skipped: number; // wells whose file could not be loaded
  saving: "saved" | "saving" | "error"; // state of changes to formations
  scales: Scales; // track scales, shared by all wells
  setScale: (key: ScaleKey, scale: Scale) => void;
  resetScales: () => void;
  reload: () => void;
  signOut: () => Promise<void>;
  // Saves each well. Returns the new ids and the names of files that failed.
  addParsedWells: (items: NewWell[]) => Promise<{ ids: string[]; failed: string[] }>;
  addSampleWell: () => Promise<string>;
  deleteWell: (id: string) => Promise<void>;
  setParams: (wellId: string, zoneId: string, patch: Partial<Params>) => void;
  setMatrix: (wellId: string, zoneId: string, matrix: Matrix) => void;
  setVshFrom: (wellId: string, zoneId: string, vshFrom: VshSource) => void;
  addFormationTop: (wellId: string, depth: number) => string;
  renameZone: (wellId: string, zoneId: string, name: string) => void;
  removeZone: (wellId: string, zoneId: string) => void;
  moveTop: (wellId: string, zoneId: string, depth: number) => void;
};

const WellsContext = createContext<WellsStore | null>(null);

export function WellsProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => (supabaseConfigured ? createClient() : null), []);
  const [user, setUser] = useState<{ id: string; email: string | null } | null>(null);
  const [wells, setWells] = useState<Well[]>([]);
  const [status, setStatus] = useState<WellsStore["status"]>("loading");
  const [skipped, setSkipped] = useState(0);
  const [saving, setSaving] = useState<WellsStore["saving"]>("saved");
  const [scales, setScales] = useState<Scales>(DEFAULT_SCALES);
  const [loadCount, setLoadCount] = useState(0);
  const nextSample = useRef(0);

  // The latest wells, for the delayed save.
  const latest = useRef<Well[]>([]);
  useEffect(() => {
    latest.current = wells;
  }, [wells]);
  const dirty = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const userId = user?.id ?? null;
  const lastUserId = useRef<string | null>(null);

  // Follow sign-in and sign-out.
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user;
      setUser((current) =>
        next
          ? current?.id === next.id
            ? current
            : { id: next.id, email: next.email ?? null }
          : null,
      );
      if (!next) {
        lastUserId.current = null;
        setWells([]);
        setStatus("ready");
      } else if (next.id !== lastUserId.current) {
        // A different user: show "loading" until their wells arrive.
        lastUserId.current = next.id;
        setWells([]);
        setStatus("loading");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  // Load the user's wells when they sign in, and when asked to reload.
  useEffect(() => {
    if (!supabase || !userId) return;
    let cancelled = false;
    dirty.current.clear();
    listWells(supabase)
      .then((result) => {
        if (cancelled) return;
        setWells(result.wells);
        setSkipped(result.skipped);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, userId, loadCount]);

  const reload = useCallback(() => {
    setStatus("loading");
    setLoadCount((n) => n + 1);
  }, []);

  // Saves the formations of every changed well.
  const flush = useCallback(async () => {
    timer.current = null;
    if (!supabase) return;
    const ids = [...dirty.current];
    dirty.current.clear();
    try {
      await Promise.all(
        ids.map((id) => {
          const well = latest.current.find((w) => w.id === id);
          return well ? saveZones(supabase, id, well.zones) : null;
        }),
      );
      if (dirty.current.size === 0) setSaving("saved");
    } catch {
      ids.forEach((id) => dirty.current.add(id)); // try again with the next change
      setSaving("error");
    }
  }, [supabase]);

  // Changes one well's formations now, and saves them shortly after.
  const change = useCallback(
    (wellId: string, update: (well: Well) => Well) => {
      setWells((list) => list.map((w) => (w.id === wellId ? update(w) : w)));
      dirty.current.add(wellId);
      setSaving("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  const setScale = useCallback<WellsStore["setScale"]>((key, scale) => {
    setScales((current) => ({ ...current, [key]: scale }));
  }, []);
  const resetScales = useCallback(() => setScales(DEFAULT_SCALES), []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    if (timer.current) {
      clearTimeout(timer.current);
      await flush();
    }
    await supabase.auth.signOut();
    setWells([]);
    setUser(null);
    setStatus("loading");
  }, [supabase, flush]);

  const addParsedWells = useCallback<WellsStore["addParsedWells"]>(
    async (items) => {
      if (!supabase || !userId) throw new Error("Not signed in");
      const ids: string[] = [];
      const failed: string[] = [];
      // One at a time, so one failure does not stop the rest.
      for (const item of items) {
        try {
          const well = await saveWell(supabase, userId, item.text, item.parsed, item.fileName);
          setWells((list) => [...list, well]);
          ids.push(well.id);
        } catch {
          failed.push(item.fileName);
        }
      }
      return { ids, failed };
    },
    [supabase, userId],
  );

  const addSampleWell = useCallback(async () => {
    if (!supabase || !userId) throw new Error("Not signed in");
    const fileName = SAMPLE_FILES[nextSample.current % SAMPLE_FILES.length];
    nextSample.current += 1;
    const response = await fetch(`/samples/${fileName}`);
    if (!response.ok) throw new Error(`Could not load ${fileName}`);
    const text = await response.text();
    const well = await saveWell(supabase, userId, text, parseLas(text, fileName), fileName);
    setWells((list) => [...list, well]);
    return well.id;
  }, [supabase, userId]);

  const deleteWell = useCallback(
    async (id: string) => {
      if (!supabase || !userId) throw new Error("Not signed in");
      dirty.current.delete(id);
      await removeWell(supabase, userId, id);
      setWells((list) => list.filter((w) => w.id !== id));
    },
    [supabase, userId],
  );

  const setParams = useCallback<WellsStore["setParams"]>(
    (wellId, zoneId, patch) =>
      change(wellId, (w) => ({
        ...w,
        zones: w.zones.map((z) =>
          z.id === zoneId ? { ...z, params: { ...z.params, ...patch } } : z,
        ),
      })),
    [change],
  );

  // Choosing a matrix also sets its usual matrix density.
  const setMatrix = useCallback<WellsStore["setMatrix"]>(
    (wellId, zoneId, matrix) =>
      change(wellId, (w) => ({
        ...w,
        zones: w.zones.map((z) =>
          z.id === zoneId
            ? { ...z, matrix, params: { ...z.params, rhoMa: MATRIX[matrix].rhoMa } }
            : z,
        ),
      })),
    [change],
  );

  // Changing the gamma ray curve used for Vsh also picks GR shale and PHIT
  // shale again, because the two curves read different values in shale.
  const setVshFrom = useCallback<WellsStore["setVshFrom"]>(
    (wellId, zoneId, vshFrom) =>
      change(wellId, (w) => {
        const index = w.zones.findIndex((z) => z.id === zoneId);
        if (index < 0 || w.zones[index].vshFrom === vshFrom) return w;
        const next = { ...w, zones: w.zones.map((z, i) => (i === index ? { ...z, vshFrom } : z)) };
        const picked = pickShale(next, index);
        return {
          ...next,
          zones: next.zones.map((z, i) =>
            i === index ? { ...z, params: { ...z.params, ...picked } } : z,
          ),
        };
      }),
    [change],
  );

  const addFormationTop = useCallback<WellsStore["addFormationTop"]>(
    (wellId, depth) => {
      const zoneId = `${wellId}-t${crypto.randomUUID().slice(0, 8)}`;
      change(wellId, (w) => {
        if (depth <= w.top || depth >= w.base) return w;
        if (w.zones.some((z) => Math.abs(z.top - depth) < w.step)) return w;
        // The new formation starts with the settings of the one it splits.
        const parent = [...w.zones].reverse().find((z) => z.top <= depth) ?? w.zones[0];
        const zone: Zone = {
          id: zoneId,
          name: `Formation ${w.zones.length + 1}`,
          top: depth,
          matrix: parent.matrix,
          vshFrom: parent.vshFrom,
          params: { ...parent.params },
        };
        return { ...w, zones: [...w.zones, zone].sort((a, b) => a.top - b.top) };
      });
      return zoneId;
    },
    [change],
  );

  const renameZone = useCallback<WellsStore["renameZone"]>(
    (wellId, zoneId, name) =>
      change(wellId, (w) => ({
        ...w,
        zones: w.zones.map((z) => (z.id === zoneId ? { ...z, name: name.slice(0, 80) } : z)),
      })),
    [change],
  );

  // Removing a top merges the formation into the one above it.
  const removeZone = useCallback<WellsStore["removeZone"]>(
    (wellId, zoneId) =>
      change(wellId, (w) =>
        w.zones[0].id === zoneId ? w : { ...w, zones: w.zones.filter((z) => z.id !== zoneId) },
      ),
    [change],
  );

  const moveTop = useCallback<WellsStore["moveTop"]>(
    (wellId, zoneId, depth) =>
      change(wellId, (w) => {
        const index = w.zones.findIndex((z) => z.id === zoneId);
        if (index <= 0) return w; // the first formation starts at the top of the log
        const lowest = w.zones[index - 1].top + w.step;
        const highest = (w.zones[index + 1]?.top ?? w.base) - w.step;
        const snapped = w.top + Math.round((depth - w.top) / w.step) * w.step;
        const top = Math.min(highest, Math.max(lowest, snapped));
        if (top === w.zones[index].top) return w;
        return { ...w, zones: w.zones.map((z, i) => (i === index ? { ...z, top } : z)) };
      }),
    [change],
  );

  const email = user?.email ?? null;
  const value = useMemo(
    () => ({
      wells,
      status,
      email,
      skipped,
      saving,
      scales,
      setScale,
      resetScales,
      reload,
      signOut,
      addParsedWells,
      addSampleWell,
      deleteWell,
      setParams,
      setMatrix,
      setVshFrom,
      addFormationTop,
      renameZone,
      removeZone,
      moveTop,
    }),
    [
      wells,
      status,
      email,
      skipped,
      saving,
      scales,
      setScale,
      resetScales,
      reload,
      signOut,
      addParsedWells,
      addSampleWell,
      deleteWell,
      setParams,
      setMatrix,
      setVshFrom,
      addFormationTop,
      renameZone,
      removeZone,
      moveTop,
    ],
  );

  return <WellsContext.Provider value={value}>{children}</WellsContext.Provider>;
}

export function useWells(): WellsStore {
  const store = useContext(WellsContext);
  if (!store) throw new Error("useWells must be used inside WellsProvider");
  return store;
}
