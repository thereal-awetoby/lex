"use client";

import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { MANDATE_ABI } from "@lex/sdk";
import { useNetwork } from "./useNetwork";

export function useMandateRead(mandateId: bigint | undefined) {
  const net = useNetwork();
  return useReadContract({
    address: net.mandate,
    abi: MANDATE_ABI,
    chainId: net.chainId,
    functionName: "getMandate",
    args: mandateId !== undefined ? [mandateId] : undefined,
    query: { enabled: !!net.mandate && mandateId !== undefined },
  });
}

export function useCanSpend(
  mandateId: bigint | undefined,
  amount: bigint | undefined,
  counterparty: `0x${string}` | undefined,
  category: `0x${string}` | undefined
) {
  const net = useNetwork();
  return useReadContract({
    address: net.mandate,
    abi: MANDATE_ABI,
    chainId: net.chainId,
    functionName: "canSpend",
    args:
      mandateId !== undefined && amount !== undefined && counterparty && category
        ? [mandateId, amount, counterparty, category]
        : undefined,
    query: {
      enabled: !!net.mandate && mandateId !== undefined && amount !== undefined && !!counterparty && !!category,
    },
  });
}

export function useReceipt(receiptId: bigint | undefined) {
  const net = useNetwork();
  return useReadContract({
    address: net.mandate,
    abi: MANDATE_ABI,
    chainId: net.chainId,
    functionName: "getReceipt",
    args: receiptId !== undefined ? [receiptId] : undefined,
    query: { enabled: !!net.mandate && receiptId !== undefined },
  });
}

export function useException(exceptionId: bigint | undefined) {
  const net = useNetwork();
  return useReadContract({
    address: net.mandate,
    abi: MANDATE_ABI,
    chainId: net.chainId,
    functionName: "getException",
    args: exceptionId !== undefined ? [exceptionId] : undefined,
    query: { enabled: !!net.mandate && exceptionId !== undefined },
  });
}

export function useMandateWrite() {
  const net = useNetwork();
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: receiptAvailable, data: receipt, error: receiptError } = useWaitForTransactionReceipt({ hash, chainId: net.chainId });
  const isSuccess = receiptAvailable && receipt?.status === "success";
  const transactionError = receiptAvailable && receipt?.status === "reverted" ? new Error("Transaction reverted") : undefined;

  return {
    writeContract,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error: error || receiptError || transactionError,
    mandateAddress: net.mandate,
    mandateAbi: MANDATE_ABI,
  };
}
