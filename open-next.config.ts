import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Every data-bearing route in this app is dynamic (Supabase cookies), and the
// feed/sitemap are force-dynamic with Cache-Control headers, so no incremental
// cache is required. To enable ISR / `revalidatePath` on prerendered pages,
// create an R2 bucket and uncomment (see docs/DEPLOY_CLOUDFLARE.md):
//
// import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
// export default defineCloudflareConfig({ incrementalCache: r2IncrementalCache });
export default defineCloudflareConfig({});
