import React from "react";
import PageClient from '../../../events/[ksuid]/items/[itemKsuid]/edit/pageClient'

const CatalogueItemEditPage = async ({ params }: { params: Promise<{ itemKsuid: string }> }) => {
  const { itemKsuid } = await params;
  return (
    <div className="min-h-screen flex flex-col justify-start items-center px-2 sm:px-4 lg:px-8">
      <h1 className="text-2xl font-bold mb-4 w-full">Organisation Item</h1>
      <PageClient itemKsuid={itemKsuid} />
    </div>
  );
};

export default CatalogueItemEditPage;
