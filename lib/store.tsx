"use client";

// Stage 1: wells live in memory only. Refreshing the page resets them.
// Stage 3 replaces this with Supabase.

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
import { DEFAULT_PARAMS, type Params, type Well, type Zone } from "./well";

export const SAMPLE_FILES = [
  "falcon-1-clear-pay.las",
  "falcon-2-water.las",
  "falcon-3-shale.las",
  "falcon-4-two-formations.las",
  "falcon-5-nulls-washout.las",
];

export const BAD_TEST_FILES = [
  "test-missing-nphi.las",
  "test-wrapped.las",
  "test-not-really-las.las",
];

type WellsStore = {
  wells: Well[];
  status: "loading" | "ready" | "error";
  addParsedWells: (items: { parsed: ParsedLas; fileName: string }[]) => string[];
  addSampleWell: () => Promise<string>;
  deleteWell: (id: string) => void;
  setParams: (wellId: string, zoneId: string, patch: Partial<Params>) => void;
  addFormationTop: (wellId: string, depth: number) => void;
};

const WellsContext = createContext<WellsStore | null>(null);

async function fetchSample(fileName: string): Promise<ParsedLas> {
  const response = await fetch(`/samples/${fileName}`);
  if (!response.ok) throw new Error(`Could not load ${fileName}`);
  return parseLas(await response.text(), fileName);
}

export function WellsProvider({ children }: { children: ReactNode }) {
  const [wells, setWells] = useState<Well[]>([]);
  const [status, setStatus] = useState<WellsStore["status"]>("loading");
  const nextId = useRef(1);
  const nextSample = useRef(2);
  const started = useRef(false);

  const toWell = useCallback((parsed: ParsedLas, fileName: string): Well => {
    const id = `w${nextId.current++}`;
    const tops =
      parsed.formations.length > 0
        ? parsed.formations
        : [{ name: "Whole well", top: parsed.top }];
    const zones: Zone[] = tops.map((f, i) => ({
      id: `${id}-z${i + 1}`,
      name: f.name,
      // The first formation always starts at the top of the log.
      top: i === 0 ? Math.min(f.top, parsed.top) : f.top,
      params: { ...DEFAULT_PARAMS },
    }));
    return {
      id,
      name: parsed.name,
      fileName,
      top: parsed.top,
      base: parsed.base,
      step: parsed.step,
      curves: parsed.curves,
      zones,
    };
  }, []);

  // Start with two sample wells.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Promise.all(SAMPLE_FILES.slice(0, 2).map(fetchSample))
      .then((parsed) => {
        setWells(parsed.map((p, i) => toWell(p, SAMPLE_FILES[i])));
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [toWell]);

  const addParsedWells = useCallback<WellsStore["addParsedWells"]>(
    (items) => {
      const added = items.map((item) => toWell(item.parsed, item.fileName));
      setWells((list) => [...list, ...added]);
      return added.map((w) => w.id);
    },
    [toWell],
  );

  const addSampleWell = useCallback(async () => {
    const fileName = SAMPLE_FILES[nextSample.current % SAMPLE_FILES.length];
    nextSample.current += 1;
    const well = toWell(await fetchSample(fileName), fileName);
    setWells((list) => [...list, well]);
    return well.id;
  }, [toWell]);

  const deleteWell = useCallback((id: string) => {
    setWells((list) => list.filter((w) => w.id !== id));
  }, []);

  const setParams = useCallback<WellsStore["setParams"]>((wellId, zoneId, patch) => {
    setWells((list) =>
      list.map((w) =>
        w.id !== wellId
          ? w
          : {
              ...w,
              zones: w.zones.map((z) =>
                z.id === zoneId ? { ...z, params: { ...z.params, ...patch } } : z,
              ),
            },
      ),
    );
  }, []);

  const addFormationTop = useCallback<WellsStore["addFormationTop"]>((wellId, depth) => {
    setWells((list) =>
      list.map((w) => {
        if (w.id !== wellId) return w;
        if (depth <= w.top || depth >= w.base) return w;
        if (w.zones.some((z) => Math.abs(z.top - depth) < w.step)) return w;
        // The new formation starts with the settings of the one it splits.
        const parent = [...w.zones].reverse().find((z) => z.top <= depth) ?? w.zones[0];
        const zone: Zone = {
          id: `${w.id}-z${w.zones.length + 1}-${Math.round(depth * 10)}`,
          name: `Formation ${w.zones.length + 1}`,
          top: depth,
          params: { ...parent.params },
        };
        return { ...w, zones: [...w.zones, zone].sort((a, b) => a.top - b.top) };
      }),
    );
  }, []);

  const value = useMemo(
    () => ({
      wells,
      status,
      addParsedWells,
      addSampleWell,
      deleteWell,
      setParams,
      addFormationTop,
    }),
    [wells, status, addParsedWells, addSampleWell, deleteWell, setParams, addFormationTop],
  );

  return <WellsContext.Provider value={value}>{children}</WellsContext.Provider>;
}

export function useWells(): WellsStore {
  const store = useContext(WellsContext);
  if (!store) throw new Error("useWells must be used inside WellsProvider");
  return store;
}
