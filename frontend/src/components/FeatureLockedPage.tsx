import { ArrowUpRight, CheckCircle2, Crown, Lock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getPlanLabel } from "@/utils/planAccess";

interface FeatureLockedPageProps {
  title: string;
  description: string;
  bullets: string[];
}

const getTenantPlan = () => {
  try {
    const sessionPlan = localStorage.getItem("plan");
    if (sessionPlan) return getPlanLabel(sessionPlan);

    const tenentId = localStorage.getItem("tenentid");
    const savedPlans = localStorage.getItem("adminPlanOverrides");
    if (!tenentId || !savedPlans) return "Pro";
    const parsedPlans = JSON.parse(savedPlans);
    return getPlanLabel(parsedPlans[tenentId] || "Pro");
  } catch (error) {
    console.error("Error reading admin plan override:", error);
    return "Pro";
  }
};

export default function FeatureLockedPage({
  title,
  description,
  bullets,
}: FeatureLockedPageProps) {
  const navigate = useNavigate();
  const currentPlan = getTenantPlan();

  if (currentPlan !== "Free") return null;

  return (
    <div className="min-h-full bg-[linear-gradient(180deg,#f7f9fc_0%,#eef3f8_100%)] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl rounded-[28px] border border-[#ffd2a8] bg-white px-5 py-6 shadow-[0_18px_44px_rgba(15,23,42,0.08)] sm:px-7 sm:py-7">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#ffcb9e] bg-[#fff7ef] px-4 py-2 text-sm font-semibold text-[#f06d00]">
          <Crown className="h-4 w-4" />
          PRO PLAN REQUIRED
        </div>

        <div className="mt-5 flex items-start gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-[22px] bg-[#fff4ea] text-[#ff7a00]">
            <Lock className="h-7 w-7" />
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.35em] text-[#f06d00]">
              Feature Locked
            </p>
            <h1 className="mt-2 text-[2rem] font-extrabold tracking-tight text-[#0f172a]">
              {title}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-[#42526b]">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-8 rounded-[24px] border border-[#d8e2ef] bg-[#f8fbff] p-5">
          <h2 className="text-xl font-bold text-[#0f172a]">What you unlock with Pro</h2>
          <div className="mt-5 space-y-3">
            {bullets.map((bullet) => (
              <div key={bullet} className="flex items-start gap-3 text-base text-[#24364f]">
                <CheckCircle2 className="mt-1 h-4.5 w-4.5 flex-shrink-0 text-[#ff6b00]" />
                <span>{bullet}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#5f7490]">
            Upgrade this account from admin to unlock instantly.
          </p>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ff7a00] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_rgba(255,122,0,0.24)] transition hover:bg-[#f06d00]"
          >
            Use Pro Version
            <ArrowUpRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

