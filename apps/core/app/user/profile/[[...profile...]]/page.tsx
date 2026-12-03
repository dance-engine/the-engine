"use client";
import { UserProfile, useUser, SignInButton } from "@clerk/nextjs";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import { BiSolidLockOpen } from "react-icons/bi";
import Badge from "@dance-engine/ui/Badge";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { nameFromHypenated } from "@dance-engine/utils/textHelpers";
import { isSuperAdmin } from "../../../lib/isSuperAdmin";
interface UserPermissions {
  admin?: string[]; // The admin key is optional and can be an array of strings, or undefined
  roles: { [key: string]: string[] }; // A dictionary where keys are strings and values are arrays of strings
  title?: string; // A string
  organisations?: Record<string, string[]>;
}

const orgApiCall = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/organisations`;

const CustomPage = () => {
  const { isSignedIn, user, isLoaded } = useUser();
  const { activeOrg, switchOrg, availableOrgs } = useOrgContext();
  const { data: summaryData, isLoading } = useClerkSWR(orgApiCall);

  if (!isLoaded) {
    return (
      <div className="flex items-center gap-x-4 lg:gap-x-6">
        Loading User...
      </div>
    );
  }

  if (!isSignedIn) {
    // You could also add a redirect to the sign-in page here
    return (
      <div className="flex items-center gap-x-4 lg:gap-x-6">
        <SignInButton>
          <button
            className="block px-3 py-1 text-gray-900 dark:text-white"
            role="menuitem"
            tabIndex={-1}
            id="user-menu-item-1"
          >
            Sign-in
          </button>
        </SignInButton>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-x-4 lg:gap-x-6">
        Loading orgs...
      </div>
    );
  }

  const permissions =
    user?.publicMetadata && user?.publicMetadata.roles
      ? (user?.publicMetadata as unknown as UserPermissions)
      : ({ admin: [], roles: {} } as UserPermissions);
  const specificSitesAdmind = permissions.organisations
    ? Object.keys(permissions.organisations)
    : [];
  
    
  const allSites = specificSitesAdmind.includes("*") && summaryData && summaryData.organisations ? summaryData.organisations.map((site: Record<string, string>) => {
              const orgSlug = site["organisation"] || "";
              const active = orgSlug == activeOrg;
              const siteName = site.name || "Unknown";
              return orgSlug;
            }) : ["cheese", "bread", "wine"];
  const allSitesAdmin = specificSitesAdmind.includes("*") ? [...new Set([...specificSitesAdmind,...allSites].sort())] : specificSitesAdmind;

  return (
    <div className="grid grid-cols-2 gap-4 ">
      <h2 className="text-xl col-span-full">Your Organisations, Privileges and Roles</h2>

      {isSuperAdmin(user?.publicMetadata) ? <Badge>Super Admin</Badge> : null}

      {allSitesAdmin.map((site) => {
        const siteName = site == "*" ? "All Sites" : site;
        const roles = permissions?.organisations?.[site]
          ? permissions?.organisations?.[site]
          : [];
        const active = site == activeOrg;
        return (
          <div key={`site-${site}-clerk`} className="pt-3 border border-gray-300 dark:border-slate-600 rounded-md p-3 bg-gray-100 dark:bg-white/10">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-lg">
                  {nameFromHypenated(siteName)}{" "}
                  {active ? <Badge>active</Badge> : null}
                </h2>
                <ul className="list-disc pl-4">
                  {roles.map((role: string) => {
                    return (
                      <li key={`role-${role}`}>
                        {nameFromHypenated(
                          role == "*" ? "all-permissions" : role,
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              {active || site == "*" ? <div className="bg-cerise-on-light/10 cursor-not-allowed text-white text-sm rounded-md font-bold px-3 py-1"> Active</div> : (
                <button
                  className="bg-cerise-on-light text-white text-sm rounded-md font-bold px-3 py-1"
                  onClick={() => {
                    switchOrg(siteName);
                  }}
                >
                  Switch to
                   {/* {nameFromHypenated(siteName)} */}
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* {sitesAdmind.includes("*") ? (
        <div>
          {summaryData &&
            summaryData.organisations &&
            summaryData.organisations.map((site: Record<string, string>) => {
              const orgSlug = site["organisation"] || "";
              const active = orgSlug == activeOrg;
              const siteName = site.name || "Unknown";

              // return <div key={orgSlug}>{site.name}</div>
              return (
                <div key={`site-${orgSlug}-api`} className="pt-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h2 className="text-lg">
                        {nameFromHypenated(site.name || "Unknown")}{" "}
                        {active ? <Badge>active</Badge> : null}{" "}
                      </h2>
                    </div>
                    {active ? null : (
                      <button
                        className="bg-cerise-on-light text-white text-sm rounded-md font-bold px-3 py-1"
                        onClick={() => {
                          switchOrg(orgSlug);
                        }}
                      >
                        Switch to {siteName}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          ({JSON.stringify(availableOrgs, null, 2)})
        </div>
      ) : (
        ""
      )} */}
      
      <pre className="col-span-full text-left bg-gray-50 dark:bg-white/5 p-4 rounded-md overflow-x-auto">
        
        allSites
        {JSON.stringify(allSites, null, 2)}<br/>
        
        specificSitesAdmind
        {JSON.stringify(specificSitesAdmind, null, 2)}<br/>
        
        allSitesAdmin
        {JSON.stringify(allSitesAdmin, null, 2)}<br/>
        
        public meta
        {JSON.stringify(user.publicMetadata, null, 2)}<br/>

      </pre>
      {/* <p>This is the content of the custom page.</p> */}
    </div>
  );
};

const UserProfilePage = () => {
  return (
    <div className="flex justify-center">
      <UserProfile>
        <UserProfile.Page
          label="Permissions"
          url="permissions"
          labelIcon={<BiSolidLockOpen className="w-4 h-4" />}
        >
          <CustomPage />
        </UserProfile.Page>
        {/* <UserProfile.Link label="Homepage" url="/" labelIcon={<DotIcon />} /> */}
      </UserProfile>
    </div>
  );
};

export default UserProfilePage;
