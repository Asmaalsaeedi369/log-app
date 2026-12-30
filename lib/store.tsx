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
import { MATRIX, type Matrix } from "./lithology";
import { DEFAULT_SCALES, type Scale, type ScaleKey, type Scales } from "./scales";
import { DEFAULT_PARAMS, type Params, type Well, type Zone } from "./well";

export const SAMPLE_FILES = [
  "falcon-1-clear-pay.las",
  "falcon-2-water.las",
  "falcon-3-shale.las",
  "falcon-4-two-formations.las",
  "falcon-5-nulls-washout.las",
  "falcon-6-carbonate-evaporite.las",
  "falcon-7-sand-over-limestone.las",
  "falcon-8-gas-oil-water.las",
];

export const BAD_TEST_FILES = [
  "test-missing-nphi.las",
  "test-wrapped.las",
  "test-not-really-las.las",
];

type WellsStore = {
  wells: Well[];
  status: "loading" | "ready" | "error";
  scales: Scales; // track scales, shared by all wells
  setScale: (key: ScaleKey, scale: Scale) => void;
  resetScales: () => void;
  addParsedWells: (items: { parsed: ParsedLas; fileName: string }[]) => string[];
  addSampleWell: () => Promise<string>;
  deleteWell: (id: string) => void;
  setParams: (wellId: string, zoneId: string, patch: Partial<Params>) => void;
  setMatrix: (wellId: string, zoneId: string, matrix: Matrix) => void;
  addFormationTop: (wellId: string, depth: number) => string;
  renameZone: (wellId: string, zoneId: string, name: string) => void;
  removeZone: (wellId: string, zoneId: string) => void;
  moveTop: (wellId: string, zoneId: string, depth: number) => void;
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
  const [scales, setScales] = useState<Scales>(DEFAULT_SCALES);
  const nextId = useRef(1);

  const setScale = useCallback<WellsStore["setScale"]>((key, scale) => {
    setScales((current) => ({ ...current, [key]: scale }));
  }, []);
  const resetScales = useCallback(() => setScales(DEFAULT_SCALES), []);
  const nextSample = useRef(2);
  const started = useRef(false);

  const toWell = useCallback((parsed: ParsedLas, fileName: string): Well => {
    const id = `w${nextId.current++}`;
    const tops =
      parsed.formations.length > 0
        ? parsed.formations
        : [{ name: "Whole well", top: parsed.top, matrix: "sandstone" as Matrix }];
    const zones: Zone[] = tops.map((f, i) => ({
      id: `${id}-z${i + 1}`,
      name: f.name,
      // The first formation always starts at the top of the log.
      top: i === 0 ? Math.min(f.top, parsed.top) : f.top,
      matrix: f.matrix,
      params: { ...DEFAULT_PARAMS, rhoMa: MATRIX[f.matrix].rhoMa },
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

  // Choosing a matrix also sets its usual matrix density.
  const setMatrix = useCallback<WellsStore["setMatrix"]>((wellId, zoneId, matrix) => {
    setWells((list) =>
      list.map((w) =>
        w.id !== wellId
          ? w
          : {
              ...w,
              zones: w.zones.map((z) =>
                z.id === zoneId
                  ? { ...z, matrix, params: { ...z.params, rhoMa: MATRIX[matrix].rhoMa } }
                  : z,
              ),
            },
      ),
    );
  }, []);

  const addFormationTop = useCallback<WellsStore["addFormationTop"]>((wellId, depth) => {
    const zoneId = `${wellId}-t${nextId.current++}`;
    setWells((list) =>
      list.map((w) => {
        if (w.id !== wellId) return w;
        if (depth <= w.top || depth >= w.base) return w;
        if (w.zones.some((z) => Math.abs(z.top - depth) < w.step)) return w;
        // The new formation starts with the settings of the one it splits.
        const parent = [...w.zones].reverse().find((z) => z.top <= depth) ?? w.zones[0];
        const zone: Zone = {
          id: zoneId,
          name: `Formation ${w.zones.length + 1}`,
          top: depth,
          matrix: parent.matrix,
          params: { ...parent.params },
        };
        return { ...w, zones: [...w.zones, zone].sort((a, b) => a.top - b.top) };
      }),
    );
    return zoneId;
  }, []);

  const renameZone = useCallback<WellsStore["renameZone"]>((wellId, zoneId, name) => {
    setWells((list) =>
      list.map((w) =>
        w.id !== wellId
          ? w
          : { ...w, zones: w.zones.map((z) => (z.id === zoneId ? { ...z, name } : z)) },
      ),
    );
  }, []);

  // Removing a top merges the formation into the one above it.
  const removeZone = useCallback<WellsStore["removeZone"]>((wellId, zoneId) => {
    setWells((list) =>
      list.map((w) =>
        w.id !== wellId || w.zones[0].id === zoneId
          ? w
          : { ...w, zones: w.zones.filter((z) => z.id !== zoneId) },
      ),
    );
  }, []);

  const moveTop = useCallback<WellsStore["moveTop"]>((wellId, zoneId, depth) => {
    setWells((list) =>
      list.map((w) => {
        if (w.id !== wellId) return w;
        const index = w.zones.findIndex((z) => z.id === zoneId);
        if (index <= 0) return w; // the first formation starts at the top of the log
        const lowest = w.zones[index - 1].top + w.step;
        const highest = (w.zones[index + 1]?.top ?? w.base) - w.step;
        const snapped = w.top + Math.round((depth - w.top) / w.step) * w.step;
        const top = Math.min(highest, Math.max(lowest, snapped));
        if (top === w.zones[index].top) return w;
        return { ...w, zones: w.zones.map((z, i) => (i === index ? { ...z, top } : z)) };
      }),
    );
  }, []);

  const value = useMemo(
    () => ({
      wells,
      status,
      scales,
      setScale,
      resetScales,
      addParsedWells,
      addSampleWell,
      deleteWell,
      setParams,
      setMatrix,
      addFormationTop,
      renameZone,
      removeZone,
      moveTop,
    }),
    [
      wells,
      status,
      scales,
      setScale,
      resetScales,
      addParsedWells,
      addSampleWell,
      deleteWell,
      setParams,
      setMatrix,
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
