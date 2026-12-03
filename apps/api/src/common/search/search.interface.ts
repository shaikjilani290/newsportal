export const SEARCH_SERVICE = Symbol('SEARCH_SERVICE');

export interface SearchHit {
  id: string;
  score: number;
}

export interface SearchOptions {
  limit?: number;
  offset?: number;
  categoryId?: string;
}

export interface SearchService {
  driver: 'mysql' | 'meilisearch';
  search(tenantId: string, query: string, options?: SearchOptions): Promise<SearchHit[]>;
  indexArticle(tenantId: string, articleId: string): Promise<void>;
  removeArticle(tenantId: string, articleId: string): Promise<void>;
}
