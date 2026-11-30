"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { usePublicClient } from "wagmi";
import { parseAbiItem } from "viem";
import { useNetwork } from "./useNetwork";

const SPEND_DECISION = parseAbiItem(
  "event SpendDecision(uint256 indexed mandateId, uint256 indexed receiptId, uint8 decision, uint16 reasonCode, uint256 amount, address counterparty, bytes32 category)"
);
const EXCEPTION_REQUESTED = parseAbiItem(
  "event ExceptionRequested(uint256 indexed mandateId, uint256 indexed exceptionId, uint256 amount, address counterparty)"
);

export interface DecisionLog {
  receiptId: bigint;
  decision: number;
  reasonCode: number;
  amount: bigint;
  counterparty: `0x${string}`;
  category: `0x${string}`;
  txHash: `0x${string}`;
  blockNumber: bigint;
}

export function useMandateLogs(mandateId: bigint | undefined) {
  const net = useNetwork();
  const client = usePublicClient({ chainId: net.chainId });
  const [decisions, setDecisions] = useState<DecisionLog[]>([]);
  const [exceptionIds, setExceptionIds] = useState<bigint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const generation = useRef(0);

  const load = useCallback(async () => {
    const seq = ++generation.current;
    setDecisions([]); setExceptionIds([]); setError(undefined);
    if (!client || mandateId === undefined || !net.mandate) { setLoading(false); return; }
    setLoading(true);
    setError(undefined);
    try {
      const [spendLogs, excLogs] = await Promise.all([
        client.getLogs({
          address: net.mandate,
          event: SPEND_DECISION,
          args: { mandateId },
          fromBlock: net.deployBlock,
        }),
        client.getLogs({
          address: net.mandate,
          event: EXCEPTION_REQUESTED,
          args: { mandateId },
          fromBlock: net.deployBlock,
        }),
      ]);
      if (seq !== generation.current) return;
      setDecisions(
        spendLogs
          .map((l) => ({
            receiptId: l.args.receiptId!,
            decision: Number(l.args.decision),
            reasonCode: Number(l.args.reasonCode),
            amount: l.args.amount!,
            counterparty: l.args.counterparty!,
            category: l.args.category!,
            txHash: l.transactionHash!,
            blockNumber: l.blockNumber!,
          }))
          .reverse()
      );
      setExceptionIds(excLogs.map((l) => l.args.exceptionId!).reverse());
    } catch (e: any) {
      if (seq === generation.current) setError(e?.shortMessage || e?.message || "Failed to load logs");
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [client, mandateId, net.mandate, net.deployBlock]);

  useEffect(() => {
    void load();
    return () => { generation.current++; };
  }, [load]);

  return { decisions, exceptionIds, loading, error, reload: load };
}
