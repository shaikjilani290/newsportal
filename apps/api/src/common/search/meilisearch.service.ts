import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import type { SearchHit, SearchOptions, SearchService } from './search.interface';

@Injectable()
export class MeilisearchService implements SearchService {
  readonly driver = 'meilisearch' as const;

  constructor(private readonly config: AppConfigService) {}

  private index(tenantId: string): string {
    return 'articles_' + tenantId;
  }

  async search(tenantId: string, query: string, options: SearchOptions = {}): Promise<SearchHit[]> {
    const params = new URLSearchParams({ q: query, limit: String(Math.min(options.limit ?? 20, 50)), offset: String(options.offset ?? 0) });
    if (options.categoryId) params.set('filter', 'categoryId = "' + options.categoryId + '"');
    const response = await fetch(this.config.value.MEILISEARCH_URL + '/indexes/' + this.index(tenantId) + '/search?' + params, {
      headers: this.config.value.MEILISEARCH_KEY ? { Authorization: 'Bearer ' + this.config.value.MEILISEARCH_KEY } : {},
    });
    if (!response.ok) throw new Error('Meilisearch search failed');
    const payload = (await response.json()) as { hits: Array<{ id: string; _rankingScore?: number }> };
    return payload.hits.map((hit) => ({ id: hit.id, score: hit._rankingScore ?? 1 }));
  }

  async indexArticle(_tenantId: string, _articleId: string): Promise<void> {
    // The outbox/indexer is intentionally isolated; MySQL remains the source of truth.
  }

  async removeArticle(_tenantId: string, _articleId: string): Promise<void> {}
}
