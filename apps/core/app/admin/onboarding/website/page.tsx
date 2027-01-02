import React from "react";
import { redirect } from "next/navigation";
import { getSoloEdgeConfig } from "@dance-engine/utils/solo-edge-config";
import OnboardingWebsitePageClient from "./pageClient";

const AdminOnboardingWebsitePage = async ({
  searchParams,
}: {
  searchParams: Promise<{ org?: string | string[] }>;
}) => {
  const { org } = await searchParams;
  if (typeof org !== "string" || !org) redirect("/admin/sites");

  const config = await getSoloEdgeConfig();

  return (
    <div className="flex flex-col justify-start items-center px-4 lg:px-8">
      <OnboardingWebsitePageClient
        organisation={org}
        connected={Boolean(config?.sanityProjects?.[org])}
        primaryDomain={config?.domains?.[org]?.[0] ?? null}
      />
    </div>
  );
};

export default AdminOnboardingWebsitePage;
