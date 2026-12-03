import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfigService } from '../../config/app-config.service';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}

export interface MailService {
  send(message: MailMessage): Promise<{ id: string }>;
}

@Injectable()
export class LogMailService implements MailService {
  private readonly logger = new Logger('Mail');
  constructor(private readonly config: AppConfigService) {}

  async send(message: MailMessage): Promise<{ id: string }> {
    const dir = path.resolve(process.cwd(), this.config.value.MAIL_LOG_DIR);
    await fs.promises.mkdir(dir, { recursive: true });
    const id = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const lines = [
      'From: ' + (message.from ?? this.config.value.MAIL_FROM),
      'To: ' + message.to,
      'Subject: ' + message.subject,
      'Date: ' + new Date().toUTCString(),
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      '',
      message.text,
    ];
    await fs.promises.writeFile(path.join(dir, id + '.eml'), lines.join('\r\n'), 'utf8');
    this.logger.log('Mail written to ' + dir + '/' + id + '.eml for ' + message.to);
    return { id };
  }
}

@Injectable()
export class SmtpMailService implements MailService {
  private transporter: Transporter;
  constructor(private readonly config: AppConfigService) {
    this.transporter = nodemailer.createTransport({
      host: config.value.SMTP_HOST,
      port: config.value.SMTP_PORT,
      secure: config.value.SMTP_SECURE,
      auth: config.value.SMTP_USER ? { user: config.value.SMTP_USER, pass: config.value.SMTP_PASSWORD } : undefined,
    });
  }

  async send(message: MailMessage): Promise<{ id: string }> {
    const result = await this.transporter.sendMail({
      from: message.from ?? this.config.value.MAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments,
    });
    return { id: result.messageId };
  }
}
