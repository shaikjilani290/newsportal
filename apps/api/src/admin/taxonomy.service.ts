import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { categorySchema, districtSchema, slugify } from '@news/shared';
import { Article, Category, District, Tag } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AuditService } from '../common/services/audit.service';

@Injectable()
export class TaxonomyService {
  constructor(
    private readonly context: TenantContextService,
    private readonly audit: AuditService,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(District) private readonly districts: Repository<District>,
    @InjectRepository(Tag) private readonly tags: Repository<Tag>,
    @InjectRepository(Article) private readonly articles: Repository<Article>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }

  async listCategories() {
    const rows = await this.categories.find({ where: { tenantId: this.tenantId }, order: { sortOrder: 'ASC' } });
    const counts = await this.articles.createQueryBuilder('a').select('a.category_id', 'categoryId').addSelect('COUNT(*)', 'count').where('a.tenant_id = :tenantId', { tenantId: this.tenantId }).groupBy('a.category_id').getRawMany<{ categoryId: string; count: string }>();
    const countMap = new Map(counts.map((c) => [c.categoryId, Number(c.count)]));
    return rows.map((c) => ({ ...c, articleCount: countMap.get(c.id) ?? 0 }));
  }

  async createCategory(input: unknown) {
    const data = categorySchema.parse(input);
    const slug = slugify(data.slug || data.nameEn);
    if (await this.categories.findOne({ where: { tenantId: this.tenantId, slug } })) throw new BadRequestException('Category slug already exists');
    const category = await this.categories.save(this.categories.create({ tenantId: this.tenantId, slug, nameTe: data.nameTe, nameEn: data.nameEn, descriptionTe: data.descriptionTe ?? null, color: data.color, sortOrder: data.sortOrder, isActive: data.isActive, showInMenu: data.showInMenu }));
    await this.audit.record('category.create', 'category', category.id, { slug });
    return category;
  }

  async updateCategory(id: string, input: unknown) {
    const data = categorySchema.partial().parse(input);
    const category = await this.categories.findOne({ where: { id, tenantId: this.tenantId } });
    if (!category) throw new NotFoundException('Category not found');
    if (data.slug && data.slug !== category.slug) {
      const slug = slugify(data.slug);
      if (await this.categories.findOne({ where: { tenantId: this.tenantId, slug } })) throw new BadRequestException('Category slug already exists');
      category.slug = slug;
    }
    Object.assign(category, {
      ...(data.nameTe !== undefined ? { nameTe: data.nameTe } : {}),
      ...(data.nameEn !== undefined ? { nameEn: data.nameEn } : {}),
      ...(data.descriptionTe !== undefined ? { descriptionTe: data.descriptionTe ?? null } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.showInMenu !== undefined ? { showInMenu: data.showInMenu } : {}),
    });
    return this.categories.save(category);
  }

  async deleteCategory(id: string) {
    const used = await this.articles.count({ where: { tenantId: this.tenantId, categoryId: id } });
    if (used > 0) throw new BadRequestException('Move or archive the ' + used + ' stories in this category first');
    const category = await this.categories.findOne({ where: { id, tenantId: this.tenantId } });
    if (!category) throw new NotFoundException('Category not found');
    await this.categories.remove(category);
    return { ok: true };
  }

  async listDistricts() {
    return this.districts.find({ where: { tenantId: this.tenantId }, order: { state: 'ASC', sortOrder: 'ASC' } });
  }

  async createDistrict(input: unknown) {
    const data = districtSchema.parse(input);
    const slug = slugify(data.name);
    if (await this.districts.findOne({ where: { tenantId: this.tenantId, slug } })) throw new BadRequestException('District already exists');
    return this.districts.save(this.districts.create({ tenantId: this.tenantId, slug, name: data.name, state: data.state, sortOrder: 0, isActive: true }));
  }

  async updateDistrict(id: string, input: unknown) {
    const district = await this.districts.findOne({ where: { id, tenantId: this.tenantId } });
    if (!district) throw new NotFoundException('District not found');
    const data = districtSchema.partial().parse(input);
    if (data.name) district.name = data.name;
    if (data.state) district.state = data.state;
    return this.districts.save(district);
  }

  async deleteDistrict(id: string) {
    const used = await this.articles.count({ where: { tenantId: this.tenantId, districtId: id } });
    if (used > 0) throw new BadRequestException('This district is used by ' + used + ' stories');
    await this.districts.delete({ id, tenantId: this.tenantId });
    return { ok: true };
  }

  async listTags(q?: string) {
    const builder = this.tags.createQueryBuilder('t').where('t.tenant_id = :tenantId', { tenantId: this.tenantId }).orderBy('t.name', 'ASC').take(200);
    if (q) builder.andWhere('t.name LIKE :q', { q: '%' + q + '%' });
    return builder.getMany();
  }
}