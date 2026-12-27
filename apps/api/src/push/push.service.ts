import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { PushCampaign, PushDelivery, PushSubscription, Tenant } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { CryptoService } from '../common/services/crypto.service';
import { AuditService } from '../common/services/audit.service';

interface BrowserSubscription { endpoint: string; keys: { p256dh: string; auth: string } }

@Injectable()
export class PushService {
  constructor(
    @InjectRepository(PushSubscription) private readonly subscriptions: Repository<PushSubscription>,
    @InjectRepository(PushCampaign) private readonly campaigns: Repository<PushCampaign>,
    @InjectRepository(PushDelivery) private readonly deliveries: Repository<PushDelivery>,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    private readonly context: TenantContextService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }

  private async vapid(): Promise<{ publicKey: string; privateKey: string }> {
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    const settings = { ...(tenant.settings ?? {}) } as Record<string, unknown>;
    if (settings.vapidPublicKey && settings.vapidPrivateKey) {
      try { return { publicKey: String(settings.vapidPublicKey), privateKey: this.crypto.decrypt<string>(String(settings.vapidPrivateKey)) }; }
      catch { /* regenerate below */ }
    }
    const keys = webpush.generateVAPIDKeys();
    tenant.settings = { ...settings, vapidPublicKey: keys.publicKey, vapidPrivateKey: this.crypto.encrypt(keys.privateKey) };
    await this.tenants.save(tenant);
    return keys;
  }

  async publicKey(): Promise<{ publicKey: string }> {
    return { publicKey: (await this.vapid()).publicKey };
  }

  async subscribe(input: { subscription: BrowserSubscription; topics?: string[]; userId?: string | null }): Promise<{ ok: boolean }> {
    const endpoint = String(input.subscription?.endpoint ?? '');
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) throw new BadRequestException('Invalid push endpoint');
    const p256dh = String(input.subscription?.keys?.p256dh ?? '');
    const auth = String(input.subscription?.keys?.auth ?? '');
    if (!p256dh || !auth || p256dh.length > 500 || auth.length > 200) throw new BadRequestException('Invalid subscription keys');
    const endpointHash = createHash('sha256').update(endpoint).digest('hex');
    // Subscriptions are tenant-scoped even though the endpoint hash column is
    // globally unique; a hash already owned by another publication is rejected
    // rather than silently reassigned.
    let record = await this.subscriptions.findOne({ where: { endpointHash, tenantId: this.tenantId } });
    if (!record) {
      const foreign = await this.subscriptions.findOne({ where: { endpointHash } });
      if (foreign && foreign.tenantId !== this.tenantId) throw new BadRequestException('Subscription belongs to another publication');
      record = this.subscriptions.create({ tenantId: this.tenantId, endpointHash, userId: input.userId ?? null, endpoint, p256dh, auth, isActive: true, failureCount: 0 });
    }
    record.endpoint = endpoint; record.p256dh = p256dh; record.auth = auth; record.isActive = true; record.failureCount = 0;
    if (input.userId) record.userId = input.userId;
    if (Array.isArray(input.topics)) record.topics = input.topics.map((t) => String(t).slice(0, 40)).filter(Boolean).slice(0, 20);
    await this.subscriptions.save(record);
    return { ok: true };
  }

  async unsubscribe(endpoint: string): Promise<{ ok: boolean }> {
    const endpointHash = createHash('sha256').update(String(endpoint)).digest('hex');
    await this.subscriptions.update({ endpointHash, tenantId: this.tenantId }, { isActive: false });
    return { ok: true };
  }

  async overview() {
    const [subscribers, active, campaigns] = await Promise.all([
      this.subscriptions.count({ where: { tenantId: this.tenantId } }),
      this.subscriptions.count({ where: { tenantId: this.tenantId, isActive: true } }),
      this.campaigns.count({ where: { tenantId: this.tenantId } }),
    ]);
    return { subscribers, active, campaigns };
  }

  async listCampaigns() {
    return this.campaigns.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' }, take: 100 });
  }

  async createCampaign(input: { title: string; body: string; url?: string; topics?: string[] }) {
    const title = String(input.title ?? '').trim();
    const body = String(input.body ?? '').trim();
    if (title.length < 2 || title.length > 160) throw new BadRequestException('Title must be 2-160 characters');
    if (body.length < 2 || body.length > 500) throw new BadRequestException('Message must be 2-500 characters');
    const url = String(input.url ?? '/').slice(0, 500);
    return this.campaigns.save(this.campaigns.create({
      tenantId: this.tenantId, title, body, url, topics: input.topics ?? [],
      status: 'draft', createdBy: this.context.currentUser().id ?? null,
    }));
  }

  async send(id: string) {
    const campaign = await this.campaigns.findOne({ where: { id, tenantId: this.tenantId } });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.status === 'sent') return campaign;
    const keys = await this.vapid();
    webpush.setVapidDetails('mailto:push@newsportal.local', keys.publicKey, keys.privateKey);
    campaign.status = 'sending';
    await this.campaigns.save(campaign);
    const rows = await this.subscriptions.find({ where: { tenantId: this.tenantId, isActive: true }, take: 5000 });
    const breaking = Array.isArray(campaign.topics) && campaign.topics.includes('breaking');
    const payload = {
      title: campaign.title,
      body: campaign.body,
      url: campaign.url,
      campaignId: campaign.id,
      tag: 'tn-campaign-' + campaign.id,
      icon: '/api/public/pwa-icon/192',
      badge: '/api/public/pwa-icon/64',
      breaking,
      requireInteraction: breaking,
      data: { url: campaign.url, campaignId: campaign.id },
    };
    let sent = 0; let failed = 0;
    for (const row of rows) {
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: breaking ? 'high' : 'normal' });
        sent++; row.failureCount = 0; row.lastSuccessAt = new Date();
        await this.deliveries.save(this.deliveries.create({ tenantId: this.tenantId, campaignId: campaign.id, subscriptionId: row.id, status: 'sent' }));
      } catch (error) {
        failed++;
        const statusCode = (error as { statusCode?: number }).statusCode ?? 0;
        row.failureCount += 1;
        if (statusCode === 404 || statusCode === 410 || row.failureCount >= 5) row.isActive = false;
        await this.deliveries.save(this.deliveries.create({ tenantId: this.tenantId, campaignId: campaign.id, subscriptionId: row.id, status: 'failed', error: (error as Error).message?.slice(0, 500) ?? 'Unknown error' }));
      }
    }
    try { await this.subscriptions.save(rows); } catch { /* best effort */ }
    campaign.status = 'sent'; campaign.sentCount = sent; campaign.failedCount = failed; campaign.sentAt = new Date();
    await this.campaigns.save(campaign);
    await this.audit.record('push.send', 'push_campaign', campaign.id, { sent, failed });
    return campaign;
  }

  /**
   * Creates and delivers a push notification for a newly published article.
   * No-op when the publication has no active subscribers.
   */
  async notifyArticle(input: { articleId: string; titleTe: string; shortSummaryTe?: string | null; summaryTe?: string | null; url: string; isBreaking: boolean }): Promise<{ campaignId: string; sent: number } | null> {
    const active = await this.subscriptions.count({ where: { tenantId: this.tenantId, isActive: true } });
    if (!active) return null;
    const raw = String(input.shortSummaryTe ?? input.summaryTe ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const body = (raw || input.titleTe).slice(0, 300);
    const title = input.titleTe.trim().slice(0, 160) || 'Breaking news';
    const safeUrl = /^\/(?!\/)/.test(input.url) ? input.url.slice(0, 500) : '/';
    const campaign = await this.createCampaign({ title, body, url: safeUrl, topics: input.isBreaking ? ['breaking'] : ['news'] });
    const result = await this.send(campaign.id);
    return { campaignId: campaign.id, sent: result.sentCount };
  }

  async subscribeUser(userId: string | null): Promise<{ ok: boolean }> { return { ok: Boolean(userId) }; }

  async sendTest(title: string, body: string, url = '/') {
    return this.send((await this.createCampaign({ title, body, url })).id);
  }
}