"use client";

import { formatUnits } from "viem";
import { useEffect, useState } from "react";
import { useNetwork } from "@/hooks/useNetwork";
import { useException, useMandateWrite } from "@/hooks/useMandate";

const ZERO = "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

export function ExceptionQueue({
  exceptionIds,
  canAct,
  canExecute,
  timeDelay,
}: {
  exceptionIds: bigint[];
  canAct: boolean;
  canExecute: boolean;
  timeDelay: bigint;
}) {
  if (exceptionIds.length === 0) {
    return <p className="text-sm text-gray-500">No exception requests.</p>;
  }
  return (
    <div className="space-y-2">
      {exceptionIds.map((id) => (
        <ExceptionRow key={id.toString()} id={id} canAct={canAct} canExecute={canExecute} timeDelay={timeDelay} />
      ))}
    </div>
  );
}

function ExceptionRow({ id, canAct, canExecute, timeDelay }: { id: bigint; canAct: boolean; canExecute: boolean; timeDelay: bigint }) {
  const net = useNetwork();
  const { data, refetch, error: readError, isLoading } = useException(id);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => { const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 10000); return () => clearInterval(timer); }, []);
  const { writeContract, mandateAddress, mandateAbi, isPending, isConfirming, isSuccess, hash, error } = useMandateWrite();
  useEffect(() => { if (isSuccess) void refetch(); }, [isSuccess, hash, refetch]);

  if (readError) return <p className="text-red-600 text-sm">Could not load exception #{id.toString()}. <button className="underline" onClick={() => void refetch()}>Retry</button></p>;
  if (!data) return <p className="text-sm">{isLoading ? "Loading" : "No data for"} exception #{id.toString()}.</p>;
  const e = data as any;
  const status = !e.resolved ? "Pending" : e.approved ? "Approved" : "Rejected";
  const delayReady =
    timeDelay > 0n && BigInt(now) >= BigInt(e.createdAt) + timeDelay;
  const busy = isPending || isConfirming;

  const act = (functionName: "approveException" | "rejectException" | "executeException") => {
    writeContract(
      {
        chainId: net.chainId,
        address: mandateAddress,
        abi: mandateAbi,
        functionName,
        args: functionName === "rejectException" ? [id] : [id, ZERO],
      } as any
    );
  };

  return (
    <div className="border rounded p-3 text-sm space-y-1">
      <div className="flex justify-between">
        <span className="font-medium">Exception #{id.toString()}</span>
        <span className="text-gray-500">{status}</span>
      </div>
      <p>
        {formatUnits(e.amount, 6)} to <span className="font-mono text-xs">{e.counterparty}</span>
      </p>
      <p className="text-gray-500">{e.reason}</p>
      <p className="text-gray-500">Approvals: {e.approvalCount.toString()}. Approval may execute immediately if the threshold is met; execution rechecks non-overridable rules.</p>
      {(canAct || canExecute) && !e.resolved && (
        <div className="flex gap-2 pt-1">
          {canAct && <><button
            onClick={() => act("approveException")}
            disabled={busy}
            className="px-3 py-1 bg-black text-white rounded disabled:opacity-50"
          >
            Approve
          </button>
          <button
            onClick={() => act("rejectException")}
            disabled={busy}
            className="px-3 py-1 border rounded disabled:opacity-50"
          >
            Reject
          </button></>}
          {canExecute && delayReady && e.approvalCount > 0n && (
            <button
              onClick={() => act("executeException")}
              disabled={busy}
              className="px-3 py-1 border rounded disabled:opacity-50"
            >
              Execute
            </button>
          )}
        </div>
      )}
      {error && <p className="text-red-600 text-xs">{(error as any).shortMessage || error.message}</p>}
    </div>
  );
}
