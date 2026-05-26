export type UserPlan = "free" | "pro";

export const normalizePlan = (plan?: string | null): UserPlan => {
  if (typeof plan !== "string") {
    return "pro";
  }

  return plan.trim().toLowerCase() === "free" ? "free" : "pro";
};

export const getPlanLabel = (plan?: string | null): "Free" | "Pro" => {
  return normalizePlan(plan) === "free" ? "Free" : "Pro";
};

export const getBackendPlanValue = (plan?: string | null): "free" | "pro" => {
  return normalizePlan(plan);
};
