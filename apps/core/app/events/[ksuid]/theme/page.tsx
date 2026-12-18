import EventThemePageClient from "./pageClient";

export default async function EventThemePage({
  params,
}: {
  params: Promise<{ ksuid: string }>;
}) {
  const { ksuid } = await params;

  return (
    <div className="flex min-h-screen flex-col items-center justify-start px-2 sm:px-4 lg:px-8">
      <div className="w-full">
        <h1 className="mb-2 text-2xl font-bold">Event Theme</h1>
        <p className="mb-6 text-sm text-gray-600 dark:text-dark-secondary">
          Choose the layout, colours and custom CSS for this event page.
        </p>
      </div>
      <EventThemePageClient ksuid={ksuid} />
    </div>
  );
}
