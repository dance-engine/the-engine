"use client";

import { createContext, type ReactNode } from "react";

/** A site theme's own icon for the highlighted pass's tag, in place of the sparkles. Provided by its event layout. */
export const HighlightIconContext = createContext<ReactNode>(null);
