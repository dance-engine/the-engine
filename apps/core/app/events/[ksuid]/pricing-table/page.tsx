import Link from "next/link";
import PricingTablePageClient from "./pageClient";

export default async function EventPricingTablePage({
  params,
}: {
  params: Promise<{ ksuid: string }>;
}) {
  const { ksuid } = await params;

  return (
    <div className="flex min-h-screen flex-col items-center justify-start px-2 sm:px-4 lg:px-8">
      <div className="w-full">
        <h1 className="mb-2 text-2xl font-bold">Pricing Table</h1>
        <p className="mb-6 text-sm text-gray-600 dark:text-dark-secondary">
          Optional: lay this event&apos;s items out in a grid, such as days across the top and classes, workshops and
          parties down the side, so people can see what each pass covers. Without one, the event lists its items as
          usual. <Link href={`/events/${ksuid}/bundles`} className="font-semibold text-cerise-on-light hover:underline">Back to bundles &amp; items</Link>
        </p>
      </div>
      <PricingTablePageClient ksuid={ksuid} />
    </div>
  );
}
