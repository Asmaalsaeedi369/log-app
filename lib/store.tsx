"use client";

// Stage 1: wells live in memory only. Refreshing the page resets them.
// Stage 3 replaces this with Supabase.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  buildSampleWell,
  KIND_LABEL,
  type Well,
  type WellKind,
} from "./sample-data";

type WellsStore = {
  wells: Well[];
  addSampleWell: () => string;
  addUploadedWell: (fileName: string) => string;
  deleteWell: (id: string) => void;
};

const WellsContext = createContext<WellsStore | null>(null);

const SAMPLE_ORDER: WellKind[] = ["shale", "clear", "water"];

export function WellsProvider({ children }: { children: ReactNode }) {
  const [wells, setWells] = useState<Well[]>(() => [
    buildSampleWell("clear", "w1", "Falcon-1", "falcon-1.las"),
    buildSampleWell("water", "w2", "Falcon-2", "falcon-2.las"),
  ]);
  const nextId = useRef(3);
  const sampleCount = useRef(0);

  const addSampleWell = useCallback(() => {
    const kind = SAMPLE_ORDER[sampleCount.current % SAMPLE_ORDER.length];
    sampleCount.current += 1;
    const id = `w${nextId.current++}`;
    const name = `Sample ${sampleCount.current} (${KIND_LABEL[kind]})`;
    setWells((list) => [
      ...list,
      buildSampleWell(kind, id, name, `sample-${kind}.las`),
    ]);
    return id;
  }, []);

  const addUploadedWell = useCallback((fileName: string) => {
    const id = `w${nextId.current++}`;
    const name = fileName.replace(/\.las$/i, "") || "Uploaded well";
    // Stage 1: the file is not read yet, so sample curves are shown.
    setWells((list) => [...list, buildSampleWell("clear", id, name, fileName)]);
    return id;
  }, []);

  const deleteWell = useCallback((id: string) => {
    setWells((list) => list.filter((w) => w.id !== id));
  }, []);

  const value = useMemo(
    () => ({ wells, addSampleWell, addUploadedWell, deleteWell }),
    [wells, addSampleWell, addUploadedWell, deleteWell],
  );

  return <WellsContext.Provider value={value}>{children}</WellsContext.Provider>;
}

export function useWells(): WellsStore {
  const store = useContext(WellsContext);
  if (!store) throw new Error("useWells must be used inside WellsProvider");
  return store;
}
