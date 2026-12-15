import React from "react";
import { LuCalendarPlus2, LuTable } from "react-icons/lu";
import Link from "next/link";
import PageBundlesClient from "./pageClient";

const EventBundlesPage = async ({ params }: { params: Promise<{ ksuid: string }> }) => {
  const { ksuid } = await params;

  return (
    <div className="flex flex-col justify-start items-center relative">
      <div className="sm:flex sm:items-center w-full px-4 lg:px-8 pb-0">
        <div className="sm:flex-auto">
          <h1 className="text-base font-semibold text-gray-900 dark:text-white">Bundles & Items</h1>
          <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
            Manage bundles and items for this event
          </p>
        </div>
        <div className="mt-4 sm:mt-0 sm:ml-16 flex gap-2 sm:flex-none">
          <Link 
            href={`/events/${ksuid}/pricing-table`}
            className="flex w-fit gap-1 items-center rounded-md border border-dark-background px-3 py-2 text-center text-sm font-semibold text-dark-background dark:border-white dark:text-white shadow-xs hover:bg-gray-100 dark:hover:bg-white/10"
          >
            <LuTable className="w-6 h-6"/> Pricing Table
          </Link>
          <Link 
            href={`/events/${ksuid}/items/new`}
            type="button"
            className="flex w-fit gap-1 items-center rounded-md bg-dark-background px-3 py-2 text-center text-sm font-semibold text-white shadow-xs hover:bg-dark-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-highlight"
          >
            <LuCalendarPlus2 className="w-6 h-6"/> Add Item
          </Link>
          <Link 
            href={`/events/${ksuid}/bundles/new`}
            type="button"
            className="flex w-fit gap-1 items-center rounded-md bg-dark-background px-3 py-2 text-center text-sm font-semibold text-white shadow-xs hover:bg-dark-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-highlight"
          >
            <LuCalendarPlus2 className="w-6 h-6"/> Add Bundle
          </Link>
        </div>
      </div>
      <PageBundlesClient ksuid={ksuid} />
    </div>
  );
};

export default EventBundlesPage;
