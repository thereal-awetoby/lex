"use client";
import {useRef} from "react";
import {useAccount} from "wagmi";

/** Invalidate an in-flight action even if the user switches away and back. */
export function useWalletScope() {
  const {address, chainId} = useAccount();
  const scope = useRef({address, chainId, generation: 0});
  if (scope.current.address !== address || scope.current.chainId !== chainId) {
    scope.current = {address, chainId, generation: scope.current.generation + 1};
  }
  const generation = scope.current.generation;
  return () => !!scope.current.address && scope.current.generation === generation;
}
