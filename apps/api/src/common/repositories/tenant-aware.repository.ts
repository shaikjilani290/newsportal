import type { FindManyOptions, FindOneOptions, FindOptionsWhere, ObjectLiteral, Repository } from 'typeorm';
import type { TenantBaseEntity } from '../../database/entities';
import { TenantContextService } from '../context/tenant-context';

/**
 * Enforces tenant scoping for every read and write. Services should prefer this
 * wrapper over injecting repositories directly for tenant-owned tables.
 */
export abstract class TenantAwareRepository<T extends TenantBaseEntity & ObjectLiteral> {
  protected constructor(
    protected readonly repository: Repository<T>,
    protected readonly tenantContext: TenantContextService,
  ) {}

  protected get tenantId(): string {
    return this.tenantContext.getTenantId();
  }

  protected scopedWhere(where?: FindOptionsWhere<T> | FindOptionsWhere<T>[]): FindOptionsWhere<T> | FindOptionsWhere<T>[] {
    const tenant = { tenantId: this.tenantId } as FindOptionsWhere<T>;
    if (!where) return tenant;
    return Array.isArray(where)
      ? where.map((item) => ({ ...item, ...tenant }))
      : ({ ...where, ...tenant } as FindOptionsWhere<T>);
  }

  find(options: FindManyOptions<T> = {}): Promise<T[]> {
    return this.repository.find({ ...options, where: this.scopedWhere(options.where) });
  }

  findAndCount(options: FindManyOptions<T> = {}): Promise<[T[], number]> {
    return this.repository.findAndCount({ ...options, where: this.scopedWhere(options.where) });
  }

  findOne(options: FindOneOptions<T>): Promise<T | null> {
    return this.repository.findOne({ ...options, where: this.scopedWhere(options.where as FindOptionsWhere<T>) });
  }

  findOneBy(where: FindOptionsWhere<T>): Promise<T | null> {
    return this.repository.findOneBy(this.scopedWhere(where) as FindOptionsWhere<T>);
  }

  async save(entity: T): Promise<T> {
    entity.tenantId = this.tenantId;
    return this.repository.save(entity);
  }

  async insert(values: Partial<T>): Promise<T> {
    const result = await this.repository.insert({ ...values, tenantId: this.tenantId } as any);
    const id = (result.identifiers[0] as { id: string }).id;
    return this.repository.findOneBy({ id } as FindOptionsWhere<T>) as Promise<T>;
  }

  async update(id: string, values: Partial<T>): Promise<void> {
    await this.repository.update({ id, tenantId: this.tenantId } as any, values as any);
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete({ id, tenantId: this.tenantId } as any);
  }

  async hardDelete(id: string): Promise<void> {
    await this.repository.delete({ id, tenantId: this.tenantId } as any);
  }

  async count(where?: FindOptionsWhere<T>): Promise<number> {
    return this.repository.count({ where: this.scopedWhere(where) });
  }

  protected qb(alias = 'entity') {
    return this.repository.createQueryBuilder(alias).where(alias + '.tenant_id = :tenantId', { tenantId: this.tenantId });
  }

  raw(): Repository<T> {
    return this.repository;
  }
}
