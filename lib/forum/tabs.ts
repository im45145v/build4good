// Plain (non-client) module so server components can import it.
// Importing a value from a 'use client' file gives server code a client
// reference, not the real array — that broke `.includes` on the project page.
export const TAB_IDS = ['discussion', 'needs', 'team', 'build', 'updates', 'ai', 'about'] as const;
export type TabId = (typeof TAB_IDS)[number];
