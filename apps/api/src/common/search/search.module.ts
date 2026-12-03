import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { MeilisearchService } from './meilisearch.service';
import { MysqlSearchService } from './mysql-search.service';
import { SEARCH_SERVICE } from './search.interface';

@Global()
@Module({
  providers: [
    MysqlSearchService,
    MeilisearchService,
    {
      provide: SEARCH_SERVICE,
      inject: [AppConfigService, MysqlSearchService, MeilisearchService],
      useFactory: (config: AppConfigService, mysql: MysqlSearchService, meili: MeilisearchService) => config.value.SEARCH_DRIVER === 'meilisearch' ? meili : mysql,
    },
  ],
  exports: [SEARCH_SERVICE],
})
export class SearchModule {}
