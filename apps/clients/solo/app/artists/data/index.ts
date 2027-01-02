import { powerOfWomanArtists } from "./power-of-woman";

export type ArtistType = {
  name: string;
  bio: string[];
  image: string;
  handle: string;
  instagram: string;
};

/**
 * Each organisation's artists, in a file of their own. To add an organisation, add its file here.
 * An organisation that isn't listed has no built-in artists pages, so /artists is free for its own content page.
 */
const artistsByOrganisation = new Map<string, Record<string, ArtistType>>([
  ["power-of-woman", powerOfWomanArtists],
]);

export const getArtists = (organisation: string) => artistsByOrganisation.get(organisation);
