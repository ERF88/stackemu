import { useEffect, useRef, useState } from "react";

const RATE_POINTS = 30;

/** The last 30 values of a rate, one more each time the resource is read again (`readAt` changes). */
export function useRateHistory(rate: number | undefined, readAt: number) {
  const lastRead = useRef(0);
  const [history, setHistory] = useState<number[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new reading is told by its time, not by the value
  useEffect(() => {
    if (rate === undefined || readAt === lastRead.current) return;
    lastRead.current = readAt;
    setHistory((points) => [...points, rate].slice(-RATE_POINTS));
  }, [readAt]);
  return history;
}
