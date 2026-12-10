import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { CreateCampaignForm } from "@/components/CreateCampaignForm";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  const user = await requireAuth();
  if (!user) {
    redirect("/login?next=/dashboard/new");
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/dashboard"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Start a Medical Fundraiser
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitted fundraisers start in Pending Review and go live as Verified immediately once an
          administrator reviews your hospital proofs.
        </p>
      </div>

      <CreateCampaignForm />
    </div>
  );
}
