"use client";
import {createContext, useContext, useEffect, useRef} from "react";
import {useNetwork} from "./useNetwork";

/** Kept-mounted views must invalidate outstanding multi-step actions when hidden. */
export const ActiveViewContext = createContext(true);

/** Guard follow-up wallet requests when a page, network, or active view changes. */
export function useActiveNetwork(enabled = true) {
  const {key} = useNetwork();
  const viewActive = useContext(ActiveViewContext);
  const active = useRef(false);
  const scope = useRef({key, enabled, viewActive, generation: 0});
  if (scope.current.key !== key || scope.current.enabled !== enabled || scope.current.viewActive !== viewActive) {
    scope.current = {key, enabled, viewActive, generation: scope.current.generation + 1};
  }
  const generation = scope.current.generation;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, [key]);
  return () => active.current && scope.current.generation === generation && scope.current.enabled && scope.current.viewActive && scope.current.key === key;
}
