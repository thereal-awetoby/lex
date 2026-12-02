/** A deliberately limited, local example; monetary amounts are integer cents. */
export type SimModel = {
  spent: number;
  envelope: number;
  now: number;
  windowStart: number;
  lastHeartbeat: number;
};
export type SimPayment = {
  amount: number;
  category: "data" | "compute";
  denied?: boolean;
};
export const INITIAL_SIM: SimModel = {
  spent: 0,
  envelope: 0,
  now: 300,
  windowStart: 60,
  lastHeartbeat: 60,
};
export const SIM_ORDER = [10, 5, 12, 13, 1, 2] as const;
export function simReason(
  section: number,
  payment: SimPayment,
  model: SimModel,
): number | undefined {
  switch (section) {
    case 10:
      return payment.denied ? 5 : undefined;
    case 5:
      return payment.amount > 200 ? 12 : undefined;
    case 12:
      return payment.category === "compute" &&
        model.envelope + payment.amount > 50
        ? 16
        : undefined;
    case 13:
      return model.now > model.lastHeartbeat + 3600 ? 17 : undefined;
    case 1:
      return payment.amount > 100 ? 2 : undefined;
    case 2:
      return (model.now >= model.windowStart + 86400 ? 0 : model.spent) +
        payment.amount >
        500
        ? 3
        : undefined;
  }
}
export function simSpend(model: SimModel, payment: SimPayment): SimModel {
  const expired = model.now >= model.windowStart + 86400;
  return {
    ...model,
    spent: (expired ? 0 : model.spent) + payment.amount,
    windowStart: expired ? model.now : model.windowStart,
    envelope:
      model.envelope + (payment.category === "compute" ? payment.amount : 0),
  };
}
export function simUsed(model: SimModel) {
  return model.now >= model.windowStart + 86400 ? 0 : model.spent;
}

/** Independent examples, in reading order. Checks still use contract precedence. */
export const SIM_WALKTHROUGH: {
  rule: number;
  context: string;
  payment: SimPayment;
  model: SimModel;
}[] = [
  { rule: 1, context: "A single payment exceeds the per-payment limit.", payment: { amount: 150, category: "data" }, model: INITIAL_SIM },
  { rule: 2, context: "Earlier simulated payments used 4.80 {unit} of this window.", payment: { amount: 40, category: "data" }, model: { ...INITIAL_SIM, spent: 480 } },
  { rule: 5, context: "The absolute ceiling applies even when exceptions are available.", payment: { amount: 300, category: "data" }, model: INITIAL_SIM },
  { rule: 10, context: "This recipient is on the denylist.", payment: { amount: 10, category: "data", denied: true }, model: INITIAL_SIM },
  { rule: 12, context: "Earlier simulated compute payments used 0.40 {unit} of the category limit.", payment: { amount: 20, category: "compute" }, model: { ...INITIAL_SIM, spent: 40, envelope: 40 } },
  { rule: 13, context: "Two hours have passed since the agent last checked in.", payment: { amount: 20, category: "data" }, model: { ...INITIAL_SIM, now: INITIAL_SIM.lastHeartbeat + 7200 } },
  { rule: 13, context: "The agent checks in. This payment now meets all the example rules.", payment: { amount: 20, category: "data" }, model: { ...INITIAL_SIM, now: INITIAL_SIM.lastHeartbeat + 7200, lastHeartbeat: INITIAL_SIM.lastHeartbeat + 7200 } },
];
