import { Injectable } from '@nestjs/common';

/**
 * No-op seam kept for call sites that previously asked the web tier to purge
 * ISR tags. Every public page is rendered dynamically (`force-dynamic` plus
 * `cache: 'no-store'` fetches), so there is no cache to invalidate: edits are
 * visible on the next request. The old implementation POSTed to a non-existent
 * `/api/revalidate` endpoint; it now makes no network call and never sends a
 * shared secret anywhere.
 */
@Injectable()
export class RevalidateService {
  async tags(_tags: string[], _paths: string[] = []): Promise<void> {
    return;
  }
}
