"use client";
import {useEffect, useRef} from "react";
import {useNetwork} from "./useNetwork";

/** Guard follow-up wallet requests when a page is left or its network changes. */
export function useActiveNetwork() {
  const {key} = useNetwork();
  const active = useRef(false);
  const currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, [key]);
  return () => active.current && currentKey.current === key;
}
