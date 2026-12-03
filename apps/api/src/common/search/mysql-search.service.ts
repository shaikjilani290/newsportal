import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { SearchHit, SearchOptions, SearchService } from './search.interface';

@Injectable()
export class MysqlSearchService implements SearchService {
  readonly driver = 'mysql' as const;

  constructor(private readonly dataSource: DataSource) {}

  async search(tenantId: string, query: string, options: SearchOptions = {}): Promise<SearchHit[]> {
    const cleaned = query.replace(/[+\-<>~*"@()]/g, ' ').trim().slice(0, 120);
    if (!cleaned) return [];
    const limit = Math.min(options.limit ?? 20, 50);
    const offset = Math.max(options.offset ?? 0, 0);
    const words = cleaned.split(/\s+/).filter(Boolean);
    const mode = words.length > 1 ? 'IN BOOLEAN MODE' : 'IN NATURAL LANGUAGE MODE';
    const term = words.length > 1 ? words.map((w) => '+' + w + '*').join(' ') : cleaned;
    let categoryClause = '';
    if (options.categoryId) categoryClause = ' AND a.category_id = ?';
    const sql =
      'SELECT a.id AS id, MATCH(a.title_te, a.summary_te, a.body_te) AGAINST (? ' + mode + ') AS score ' +
      'FROM articles a WHERE a.tenant_id = ? AND a.status = "published" ' + categoryClause +
      ' AND MATCH(a.title_te, a.summary_te, a.body_te) AGAINST (? ' + mode + ') ' +
      'ORDER BY score DESC, a.published_at DESC LIMIT ? OFFSET ?';
    const finalParams: Array<string | number> = [term, tenantId];
    if (options.categoryId) finalParams.push(options.categoryId);
    finalParams.push(term, limit, offset);
    const rows = await this.dataSource.query(sql, finalParams);
    return (rows as Array<{ id: string; score: number }>).map((row) => ({ id: row.id, score: Number(row.score) }));
  }

  async indexArticle(_tenantId: string, _articleId: string): Promise<void> {
    // MySQL FULLTEXT is updated transactionally with the row.
  }

  async removeArticle(_tenantId: string, _articleId: string): Promise<void> {
    // MySQL FULLTEXT is updated transactionally with the row.
  }
}
